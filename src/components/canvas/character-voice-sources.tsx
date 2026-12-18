// fastai: 角色声音的另外两种来源——内置样音库和用语音模型现场生成。两者最后都落成一个资源，再绑定为角色声音样本；
// 画布生成视频时，角色声音样本会作为参考音频（metadata.media reference_audio）随视频请求发出。
import { App, Button, Input, Select } from "antd";
import { Check, Loader2, Pause, Play, Search, WandSparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import builtinVoiceSamples from "@/lib/builtin-voice-samples.json";
import { doubaoAudioVoiceOptions, miniMaxAudioVoiceOptions, openAIAudioVoiceOptions, qwenAudioVoiceOptions } from "@/lib/audio-generation";
import { defaultAudioCapabilityConfig, type AudioCapabilityConfig } from "@/lib/model-capabilities";
import { fastaiSpeechVoiceForModel } from "@/lib/fastai-speech-voice";
import { prepareBackendGenerationTask } from "@/services/api/generation-task";
import { getResourceAccess, importResourceFromUrl, resolveResourceAccessURL, resourceIdFromStorageKey } from "@/services/api/resources";
import { createGenerationTask, queryGenerationTask, waitForGenerationTask } from "@/services/api/task-center";
import { encodeChannelModel, useEffectiveConfig, type AiConfig } from "@/stores/use-config-store";

type SpeechModel = { value: string; displayName: string; unitPriceMicrocredits: number; audio: AudioCapabilityConfig & { voiceNames?: Record<string, string>; music?: { tasks?: string[] } } };

/** 渠道模型目录里的语音合成模型（音频能力、按次或按秒计费，排除音乐型号）。 */
function collectSpeechModels(config: Pick<AiConfig, "channels">) {
    const result: SpeechModel[] = [];
    for (const channel of config.channels) {
        if (channel.enabled === false) continue;
        for (const cost of channel.modelCosts || []) {
            if (cost.capability !== "audio" || cost.available === false || !channel.models.includes(cost.model)) continue;
            const audio = ((cost.capabilityConfig?.audio as AudioCapabilityConfig | undefined) || defaultAudioCapabilityConfig(cost.protocol)) as SpeechModel["audio"];
            if (audio.music?.tasks?.length || (cost.billingMode !== "fixed_request" && cost.billingMode !== "per_second")) continue;
            const price = Number(cost.unitPriceMicrocredits);
            result.push({ value: encodeChannelModel(channel.id, cost.model), displayName: cost.displayName?.trim() || cost.model, unitPriceMicrocredits: Number.isFinite(price) ? price : 0, audio });
        }
    }
    return result;
}

const knownVoiceLabels = new Map<string, string>([...openAIAudioVoiceOptions, ...doubaoAudioVoiceOptions, ...miniMaxAudioVoiceOptions, ...qwenAudioVoiceOptions].map((item) => [item.value, item.label]));

function voiceOptions(audio: SpeechModel["audio"]) {
    return (audio.voices || []).map((value) => ({ value, label: audio.voiceNames?.[value]?.trim() || knownVoiceLabels.get(value) || value }));
}

/** 积分：1 积分 = 1,000,000 微积分。 */
function formatCredits(microcredits: number) {
    const credits = Math.max(0, microcredits) / 1_000_000;
    return String(Number(credits.toFixed(credits >= 1 ? 2 : 4)));
}

/** 音频任务结果：audio 或 audios[]，取存储键或地址。 */
function firstAudioOutput(resultJson?: string) {
    try {
        const result = JSON.parse(resultJson || "{}") as Record<string, unknown>;
        const list = Array.isArray(result.audios) && result.audios.length ? result.audios : result.audio ? [result.audio] : [];
        for (const item of list as Array<Record<string, unknown> | null>) {
            const url = String(item?.url || item?.dataUrl || "");
            const storageKey = typeof item?.storageKey === "string" ? item.storageKey : undefined;
            const durationMs = Number(item?.durationMs) || undefined;
            if (url || storageKey) return { url, storageKey, durationMs };
        }
    } catch {
        return undefined;
    }
    return undefined;
}

export type BuiltinVoiceSample = {
    id: string;
    name: string;
    display: string;
    gender: string;
    category: { key: string; label: string };
    duration?: number;
    url: string;
};

export const BUILTIN_VOICE_SAMPLES = (builtinVoiceSamples as { items: BuiltinVoiceSample[] }).items.filter((item) => /^https:\/\//.test(item.url));

/** 内置样音导入为当前用户的资源；同一条样音用固定幂等键，重复选用复用同一个资源。 */
export async function importBuiltinVoiceSample(sample: BuiltinVoiceSample) {
    const resource = await importResourceFromUrl(sample.url, "audio", {
        durationMs: sample.duration ? Math.round(sample.duration * 1000) : undefined,
        idempotencyKey: `builtin-voice:${sample.id}`,
    });
    return resource.id;
}

/** 共用一个播放器试听：直接地址或资源存储键二选一。 */
function useSourceAudition() {
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const [playing, setPlaying] = useState("");
    useEffect(() => () => audioRef.current?.pause(), []);
    const toggle = async (key: string, source: { url?: string; storageKey?: string }) => {
        const audio = audioRef.current || (audioRef.current = new Audio());
        audio.pause();
        if (playing === key) {
            setPlaying("");
            return;
        }
        setPlaying(key);
        try {
            audio.src = source.storageKey && resourceIdFromStorageKey(source.storageKey) ? resolveResourceAccessURL((await getResourceAccess(source.storageKey, "display", "playback")).url) : source.url || "";
            audio.onended = () => setPlaying("");
            await audio.play();
        } catch {
            setPlaying("");
        }
    };
    return { playing, toggle };
}

function PlayButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={`${active ? "暂停" : "试听"} ${label}`}
            className={`grid size-8 shrink-0 place-items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--workspace-accent)] ${active ? "bg-[var(--workspace-accent)] text-background" : "bg-foreground/[.06] text-foreground/70 hover:bg-foreground/[.1]"}`}
        >
            {active ? <Pause className="size-3.5" /> : <Play className="size-3.5 translate-x-px" />}
        </button>
    );
}

function UseButton({ busy, disabled, onClick, label = "使用" }: { busy: boolean; disabled: boolean; onClick: () => void; label?: string }) {
    return (
        <button
            type="button"
            disabled={disabled}
            onClick={onClick}
            className="rounded-md px-2 py-1 text-xs font-medium text-foreground/55 opacity-0 outline-none transition hover:bg-foreground/[.07] hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-[var(--workspace-accent)] group-hover:opacity-100 disabled:cursor-wait"
        >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : label}
        </button>
    );
}

/** 内置声音：分类筛选 + 搜索，试听直接播公网样音，“使用”时导入并绑定。 */
export function CharacterBuiltinVoiceLibrary({ busyKey, currentName, onPick }: { busyKey: string; currentName: string; onPick: (sample: BuiltinVoiceSample) => void }) {
    const [keyword, setKeyword] = useState("");
    const [category, setCategory] = useState("");
    const { playing, toggle } = useSourceAudition();
    const categories = useMemo(() => [...new Map(BUILTIN_VOICE_SAMPLES.map((item) => [item.category.key, item.category.label])).entries()], []);
    const query = keyword.trim().toLowerCase();
    const items = BUILTIN_VOICE_SAMPLES.filter((item) => (!category || item.category.key === category) && (!query || `${item.name} ${item.display} ${item.gender} ${item.category.label}`.toLowerCase().includes(query)));
    return (
        <div className="space-y-4">
            <Input allowClear variant="filled" value={keyword} prefix={<Search className="size-3.5 text-foreground/40" />} placeholder="搜索内置声音" onChange={(event) => setKeyword(event.target.value)} />
            <div className="flex flex-wrap gap-1.5">
                {[["", "全部"] as const, ...categories].map(([key, label]) => (
                    <button
                        key={key || "all"}
                        type="button"
                        aria-pressed={category === key}
                        onClick={() => setCategory(key)}
                        className={`rounded-full px-3 py-1 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--workspace-accent)] ${category === key ? "bg-foreground text-background" : "bg-foreground/[.05] text-foreground/60 hover:bg-foreground/[.09]"}`}
                    >
                        {label}
                    </button>
                ))}
            </div>
            <ul className="divide-y divide-border/60">
                {items.map((item) => {
                    const key = `builtin:${item.id}`;
                    const current = currentName === item.name;
                    return (
                        <li key={item.id} className="group flex items-center gap-3 py-2">
                            <PlayButton active={playing === key} label={item.name} onClick={() => void toggle(key, { url: item.url })} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[var(--fs-ui)] font-medium">{item.name}</span>
                                <span className="block truncate text-[var(--fs-label)] text-foreground/40">{[item.category.label, item.duration ? `${item.duration} 秒` : "", item.display].filter(Boolean).join(" · ")}</span>
                            </span>
                            {current ? (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground/70">
                                    <Check className="size-3.5" />
                                    使用中
                                </span>
                            ) : (
                                <UseButton busy={busyKey === key} disabled={Boolean(busyKey)} onClick={() => onPick(item)} />
                            )}
                        </li>
                    );
                })}
            </ul>
            {!items.length ? <p className="py-10 text-center text-xs text-foreground/40">没有匹配的内置声音</p> : null}
        </div>
    );
}

type GeneratedVoice = { key: string; title: string; storageKey?: string; url: string; durationMs?: number };

const DEFAULT_LINE = "这件事我记得清清楚楚，那天晚上的每一句话，我都没有忘。";

/** AI 生成：选语音模型和音色，写一句试音台词，生成后试听，满意再“使用”绑定。 */
export function CharacterVoiceGenerator({ characterName, voiceHint, busyKey, onUse }: { characterName: string; voiceHint: string; busyKey: string; onUse: (resourceId: string, title: string) => Promise<void> | void }) {
    const { message } = App.useApp();
    const config = useEffectiveConfig();
    const models = useMemo(() => collectSpeechModels(config), [config]);
    const [modelValue, setModelValue] = useState("");
    const model = models.find((item) => item.value === modelValue) || models[0];
    const voices = useMemo(() => (model ? voiceOptions(model.audio) : []), [model]);
    const [voice, setVoice] = useState("");
    const [text, setText] = useState(DEFAULT_LINE);
    const [instructions, setInstructions] = useState(voiceHint);
    const [generating, setGenerating] = useState(false);
    const [results, setResults] = useState<GeneratedVoice[]>([]);
    const [importing, setImporting] = useState("");
    const { playing, toggle } = useSourceAudition();
    const abortRef = useRef<AbortController | null>(null);
    useEffect(() => () => abortRef.current?.abort(), []);
    useEffect(() => {
        if (!model) return;
        const audio = model.audio;
        setVoice((current) => fastaiSpeechVoiceForModel(current, audio, models.map((item) => item.audio))); // fastai: 不把上个型号的预置音色带给新型号
    }, [model, models]);
    const maxChars = model?.audio.references?.promptMaxChars || 0;

    if (!models.length) return <p className="py-10 text-center text-xs leading-5 text-foreground/40">暂无可用的语音合成模型，请联系管理员在渠道里开启语音模型</p>;

    const generate = async () => {
        const prompt = text.trim();
        if (!model) return;
        if (!prompt) return void message.warning("请填写试音台词");
        if (maxChars > 0 && [...prompt].length > maxChars) return void message.warning(`试音台词最多 ${maxChars} 字`);
        const voiceLabel = voices.find((item) => item.value === voice)?.label || voice;
        const title = [characterName, voiceLabel].filter(Boolean).join(" · ") || "角色声音";
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        setGenerating(true);
        try {
            const input = await prepareBackendGenerationTask({
                mode: "audio",
                prompt,
                config: {
                    ...config,
                    model: model.value,
                    audioModel: model.value,
                    audioMode: "tts",
                    audioVoice: voice,
                    audioFormat: model.audio.formats?.includes("mp3") ? "mp3" : model.audio.defaultFormat || "",
                    audioSpeed: "",
                    audioInstructions: model.audio.instructionsSupported ? instructions.trim() : "",
                },
                metadata: { source: "character-voice", assetTitle: title },
            });
            const created = await createGenerationTask(input);
            window.dispatchEvent(new CustomEvent("wallet:updated"));
            let task = await waitForGenerationTask(created.id, { signal: controller.signal, initialTask: created, intervalMs: 2500 });
            if (!task.resultJson) task = await queryGenerationTask(task.id, { signal: controller.signal });
            const output = firstAudioOutput(task.resultJson);
            if (!output) throw new Error("生成完成但没有拿到音频，请重试");
            setResults((current) => [{ key: task.id, title, storageKey: output.storageKey, url: output.url, durationMs: output.durationMs }, ...current].slice(0, 6));
        } catch (error) {
            if (!controller.signal.aborted) message.error(error instanceof Error && error.message.trim() ? error.message : "生成失败，请稍后重试");
        } finally {
            if (abortRef.current === controller) setGenerating(false);
        }
    };

    const use = async (item: GeneratedVoice) => {
        setImporting(item.key);
        try {
            const resourceId = resourceIdFromStorageKey(item.storageKey) || (await importResourceFromUrl(item.url, "audio", { durationMs: item.durationMs, idempotencyKey: `character-voice:${item.key}` })).id;
            await onUse(resourceId, item.title);
        } catch (error) {
            message.error(error instanceof Error && error.message.trim() ? error.message : "绑定失败，请重试");
        } finally {
            setImporting("");
        }
    };

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                    <span className="block text-[var(--fs-label)] text-foreground/45">声音模型</span>
                    <Select
                        className="w-full"
                        value={model?.value}
                        onChange={setModelValue}
                        options={models.map((item) => ({ value: item.value, label: item.unitPriceMicrocredits ? `${item.displayName} · ${formatCredits(item.unitPriceMicrocredits)} 积分` : item.displayName }))}
                    />
                </label>
                <label className="space-y-1.5">
                    <span className="block text-[var(--fs-label)] text-foreground/45">音色</span>
                    <Select className="w-full" showSearch optionFilterProp="label" value={voice || undefined} placeholder={model?.audio.allowCustomVoice ? "默认音色" : "选择音色"} onChange={setVoice} options={voices} disabled={!voices.length} />
                </label>
            </div>
            <label className="block space-y-1.5">
                <span className="block text-[var(--fs-label)] text-foreground/45">试音台词{maxChars ? `（最多 ${maxChars} 字）` : ""}</span>
                <Input.TextArea value={text} autoSize={{ minRows: 2, maxRows: 5 }} onChange={(event) => setText(event.target.value)} />
            </label>
            {model?.audio.instructionsSupported ? (
                <label className="block space-y-1.5">
                    <span className="block text-[var(--fs-label)] text-foreground/45">声音描述（年龄感、音色、语气）</span>
                    <Input.TextArea value={instructions} autoSize={{ minRows: 1, maxRows: 4 }} placeholder="例如：五十多岁的男声，嗓音沙哑低沉，说话慢，带一点疲惫" onChange={(event) => setInstructions(event.target.value)} />
                </label>
            ) : null}
            <Button type="primary" block icon={generating ? <Loader2 className="size-4 animate-spin" /> : <WandSparkles className="size-4" />} disabled={generating || Boolean(busyKey)} onClick={() => void generate()}>
                {generating ? "正在生成声音" : "生成声音"}
            </Button>
            {results.length ? (
                <ul className="divide-y divide-border/60">
                    {results.map((item) => (
                        <li key={item.key} className="group flex items-center gap-3 py-2">
                            <PlayButton active={playing === item.key} label={item.title} onClick={() => void toggle(item.key, item)} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[var(--fs-ui)] font-medium">{item.title}</span>
                                <span className="text-[var(--fs-label)] text-foreground/40">{item.durationMs ? `${Math.round(item.durationMs / 1000)} 秒` : "刚刚生成"}</span>
                            </span>
                            <UseButton busy={importing === item.key} disabled={Boolean(busyKey) || Boolean(importing)} onClick={() => void use(item)} />
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-center text-xs leading-5 text-foreground/40">生成后可以先试听，满意再点「使用」绑定为角色声音；视频模型支持参考音频时，生成视频会自动带上它。</p>
            )}
        </div>
    );
}

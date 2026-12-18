import { App, Button, Input, Popover, Select, Slider, Switch } from "antd";
import {
    AudioLines,
    Check,
    ChevronDown,
    Clock3,
    Copy,
    Download,
    FilePenLine,
    Headphones,
    History,
    LoaderCircle,
    Mic,
    Music2,
    Pause,
    Play,
    RotateCcw,
    Scissors,
    SlidersHorizontal,
    Sparkles,
    Split,
    WandSparkles,
    Clapperboard,
    AudioWaveform,
    Repeat2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router";

import { WorkspacePage } from "@/components/layout/workspace-page";
import { useWorkspaceTopBarMount } from "@/components/layout/workspace-top-bar-extension";
import { fastaiSpeechVoiceForModel } from "@/lib/fastai-speech-voice";
import { cn } from "@/lib/utils";
import { downloadBrowserMedia } from "@/services/browser-download";
import { prepareBackendGenerationTask } from "@/services/api/generation-task";
import { getResourceAccess, resolveResourceAccessURL, resourceIdFromStorageKey } from "@/services/api/resources";
import { createGenerationTask, isGenerationTaskTerminalError, listGenerationTasks, queryGenerationTask, waitForGenerationTask, type GenerationTask } from "@/services/api/task-center";
import { useModelCatalogStore } from "@/stores/use-model-catalog-store";
import { useEffectiveConfig } from "@/stores/use-config-store";

import {
    MUSIC_TASKS,
    SOURCE_TASKS,
    audioStudioTaskKind,
    audioStudioTaskLabel,
    buildMusicRequest,
    collectAudioStudioModels,
    emptyMusicForm,
    formatCredits,
    formatOptions,
    lyricsBody,
    musicModelForTask,
    musicSecondsAllowed,
    musicSourceId,
    parseAudioStudioResult,
    parseLyrics,
    voiceOptions,
    type AudioMusicTask,
    type AudioStudioModel,
    type AudioStudioOutput,
    type MusicForm,
} from "./audio-studio-models";
import "./audio-studio.css";

type StudioTab = "speech" | "music";
type TaskKind = "speech" | AudioMusicTask;
type StudioTask = { task: GenerationTask; kind: TaskKind; title: string };

const TASK_ICONS: Record<AudioMusicTask, typeof Music2> = { generate: Music2, lyrics: FilePenLine, extend: AudioWaveform, replace: Scissors, cover: WandSparkles, stems: Split, video: Clapperboard };
const RECENT_LIMIT = 24;
const TASK_WAIT_MS = 40 * 60_000;

function errorText(error: unknown, fallback: string) {
    if (error instanceof Error && error.message.trim()) return error.message;
    return fallback;
}

function isActive(task: GenerationTask) {
    return task.status === "queued" || task.status === "running";
}

function relativeTime(value?: string) {
    const time = value ? Date.parse(value) : NaN;
    if (!Number.isFinite(time)) return "";
    const minutes = Math.round((Date.now() - time) / 60_000);
    if (minutes < 1) return "刚刚";
    if (minutes < 60) return `${minutes} 分钟前`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} 小时前`;
    return new Date(time).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

function formatClock(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function fileExtension(mimeType?: string) {
    if (!mimeType) return "mp3";
    if (mimeType.includes("wav")) return "wav";
    if (mimeType.includes("ogg") || mimeType.includes("opus")) return "ogg";
    if (mimeType.includes("flac")) return "flac";
    if (mimeType.includes("aac")) return "aac";
    return "mp3";
}

/** 生成资源走资源访问接口换取可播放地址（OSS / CDN 签名地址），其它地址原样使用。 */
function useMediaUrl(output?: AudioStudioOutput) {
    const [url, setUrl] = useState("");
    useEffect(() => {
        let cancelled = false;
        setUrl("");
        if (!output) return;
        if (output.storageKey && resourceIdFromStorageKey(output.storageKey)) {
            getResourceAccess(output.storageKey, "display", "original")
                .then((access) => !cancelled && setUrl(resolveResourceAccessURL(access.url)))
                .catch(() => !cancelled && setUrl(output.url));
        } else {
            setUrl(output.url);
        }
        return () => {
            cancelled = true;
        };
    }, [output?.storageKey, output?.url]);
    return url;
}

function AudioPlayer({ output, title, subtitle, actions }: { output: AudioStudioOutput; title: string; subtitle?: string; actions?: ReactNode }) {
    const src = useMediaUrl(output);
    const audioRef = useRef<HTMLAudioElement>(null);
    const [playing, setPlaying] = useState(false);
    const [time, setTime] = useState(0);
    const [duration, setDuration] = useState(output.durationMs ? output.durationMs / 1000 : 0);
    const { message } = App.useApp();
    const toggle = () => {
        const audio = audioRef.current;
        if (!audio || !src) return;
        if (audio.paused) void audio.play().catch(() => message.error("音频播放失败"));
        else audio.pause();
    };
    const download = async () => {
        try {
            await downloadBrowserMedia({ fileName: `${title || "audio"}.${fileExtension(output.mimeType)}`, storageKey: output.storageKey, url: output.url });
        } catch (error) {
            message.error(errorText(error, "下载失败"));
        }
    };
    const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
    return (
        <div className={cn("as-player", playing && "is-playing")}>
            <button type="button" className="as-player-toggle" onClick={toggle} disabled={!src} aria-label={playing ? "暂停" : "播放"}>
                {!src ? <LoaderCircle className="as-spin" /> : playing ? <Pause /> : <Play />}
            </button>
            <div className="as-player-body">
                <div className="as-player-head">
                    <strong title={title}>{title}</strong>
                    {subtitle ? <span>{subtitle}</span> : null}
                </div>
                <div className="as-player-track">
                    <input
                        type="range"
                        min={0}
                        max={duration || 0}
                        step={0.1}
                        value={time}
                        aria-label="播放进度"
                        style={{ "--as-progress": `${progress}%` } as CSSProperties}
                        onChange={(event) => {
                            const audio = audioRef.current;
                            if (!audio) return;
                            audio.currentTime = Number(event.target.value);
                            setTime(audio.currentTime);
                        }}
                    />
                    <span className="as-player-time">
                        {formatClock(time)} / {formatClock(duration)}
                    </span>
                </div>
            </div>
            <div className="as-player-actions">
                {actions}
                <Button size="small" icon={<Download />} onClick={download}>
                    下载
                </Button>
            </div>
            {src ? (
                <audio
                    ref={audioRef}
                    src={src}
                    preload="metadata"
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                    onEnded={() => setPlaying(false)}
                    onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
                    onLoadedMetadata={(event) => Number.isFinite(event.currentTarget.duration) && setDuration(event.currentTarget.duration)}
                />
            ) : null}
        </div>
    );
}

function Field({ label, aside, children, className }: { label: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <div className={cn("as-field", className)}>
            <div className="as-field-head">
                <span className="as-field-label">{label}</span>
                {aside ? <span className="as-field-aside">{aside}</span> : null}
            </div>
            {children}
        </div>
    );
}

function ModelCard({
    name,
    tag,
    icon,
    models,
    value,
    onChange,
    description,
}: {
    name: string;
    tag?: string;
    icon: ReactNode;
    models: Array<{ value: string; label: string; price: string; description?: string }>;
    value: string;
    onChange: (value: string) => void;
    description?: string;
}) {
    const [open, setOpen] = useState(false);
    const selectable = models.length > 1;
    const card = (
        <button type="button" className={cn("as-model-card", selectable && "is-selectable")} aria-haspopup={selectable ? "listbox" : undefined} aria-expanded={selectable ? open : undefined} disabled={!selectable}>
            <span className="as-model-icon">{icon}</span>
            <span className="as-model-copy">
                <span className="as-model-name">
                    <strong>{name}</strong>
                    {tag ? <em>{tag}</em> : null}
                </span>
                {description ? <span className="as-model-desc">{description}</span> : null}
            </span>
            {selectable ? <ChevronDown className="as-model-chevron" aria-hidden /> : null}
        </button>
    );
    if (!selectable) return card;
    return (
        <Popover
            open={open}
            onOpenChange={setOpen}
            trigger="click"
            placement="bottomLeft"
            arrow={false}
            rootClassName="as-model-popover"
            content={
                <div className="as-model-list" role="listbox" aria-label="选择生成模型">
                    {models.map((model) => (
                        <button
                            key={model.value}
                            type="button"
                            role="option"
                            aria-selected={model.value === value}
                            className="as-model-option"
                            onClick={() => {
                                onChange(model.value);
                                setOpen(false);
                            }}
                        >
                            <span className="as-model-option-copy">
                                <strong>{model.label}</strong>
                                {model.description ? <span>{model.description}</span> : null}
                            </span>
                            <span className="as-model-option-price">{model.price} 积分</span>
                            {model.value === value ? <Check className="as-model-option-check" aria-hidden /> : null}
                        </button>
                    ))}
                </div>
            }
        >
            {card}
        </Popover>
    );
}

function speechTag(model: AudioStudioModel) {
    if (model.audio.instructionsSupported) return "自然对话";
    if (model.audio.allowCustomVoice && (model.audio.voices?.length || 0) > 20) return "多音色";
    return "语音合成";
}

export default function AudioStudioPage() {
    const { message } = App.useApp();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const config = useEffectiveConfig();
    const catalogStatus = useModelCatalogStore((state) => state.status);
    const { speech: speechModels, music: musicFamilies } = useMemo(() => collectAudioStudioModels(config), [config]);
    const topBarMount = useWorkspaceTopBarMount();

    const tab: StudioTab = searchParams.get("tab") === "music" ? "music" : "speech";
    const setTab = (next: StudioTab) =>
        setSearchParams(
            (current) => {
                const params = new URLSearchParams(current);
                if (next === "music") params.set("tab", "music");
                else params.delete("tab");
                return params;
            },
            { replace: true },
        );

    // ---------- 文字转语音 ----------
    const [speechValue, setSpeechValue] = useState("");
    const speechModel = speechModels.find((item) => item.value === speechValue) || speechModels[0];
    const [speechText, setSpeechText] = useState("每一种声音，都值得被认真听见。用自然的语气，把灵感讲给世界听。");
    const [voice, setVoice] = useState("");
    const [format, setFormat] = useState("");
    const [speed, setSpeed] = useState(1);
    const [instructions, setInstructions] = useState("");
    const voices = useMemo(() => (speechModel ? voiceOptions(speechModel.audio) : []), [speechModel]);
    const formats = useMemo(() => (speechModel ? formatOptions(speechModel.audio) : []), [speechModel]);
    const maxChars = speechModel?.audio.references?.promptMaxChars || 0;
    useEffect(() => {
        if (!speechModel) return;
        const audio = speechModel.audio;
        setVoice((current) => fastaiSpeechVoiceForModel(current, audio, speechModels.map((item) => item.audio))); // fastai: 不把上个型号的预置音色带给新型号
        setFormat((current) => (audio.formats?.includes(current) ? current : audio.defaultFormat || audio.formats?.[0] || ""));
        setSpeed((current) => (audio.speed?.supported ? Math.min(audio.speed.max, Math.max(audio.speed.min, current)) : 1));
        if (!audio.instructionsSupported) setInstructions("");
    }, [speechModel, speechModels]);

    // ---------- 音乐创作 ----------
    const [familyKey, setFamilyKey] = useState("");
    const family = musicFamilies.find((item) => item.key === familyKey) || musicFamilies[0];
    const [musicTask, setMusicTask] = useState<AudioMusicTask>("generate");
    const activeMusicTask: AudioMusicTask = family?.tasks.includes(musicTask) ? musicTask : family?.tasks[0] || "generate";
    const musicModel = musicModelForTask(family, activeMusicTask);
    const [form, setForm] = useState<MusicForm>(emptyMusicForm);
    const [advancedOpen, setAdvancedOpen] = useState(false);
    const patchForm = (patch: Partial<MusicForm>) => setForm((current) => ({ ...current, ...patch }));

    // ---------- 任务 ----------
    const [tasks, setTasks] = useState<StudioTask[]>([]);
    const [currentId, setCurrentId] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [recentLoading, setRecentLoading] = useState(true);
    const watchers = useRef(new Map<string, AbortController>());

    const upsertTask = useCallback((task: GenerationTask, meta?: { kind: TaskKind; title: string }) => {
        setTasks((current) => {
            const index = current.findIndex((item) => item.task.id === task.id);
            if (index < 0) return meta ? [{ task, ...meta }, ...current] : current;
            const next = [...current];
            // 列表接口不带 resultJson：保留已取到的结果，避免轮询中的摘要覆盖。
            next[index] = { ...next[index], task: { ...next[index].task, ...task, resultJson: task.resultJson || next[index].task.resultJson } };
            return next;
        });
    }, []);

    const watchTask = useCallback(
        (task: GenerationTask) => {
            if (watchers.current.has(task.id)) return;
            const controller = new AbortController();
            watchers.current.set(task.id, controller);
            waitForGenerationTask(task.id, { signal: controller.signal, initialTask: task, timeoutMs: TASK_WAIT_MS, intervalMs: 3000, onTaskUpdate: (next) => upsertTask(next) })
                .then((final) => upsertTask(final))
                .catch((error) => {
                    if (controller.signal.aborted) return;
                    if (isGenerationTaskTerminalError(error)) upsertTask(error.task);
                })
                .finally(() => watchers.current.delete(task.id));
        },
        [upsertTask],
    );

    useEffect(() => {
        const controller = new AbortController();
        const map = watchers.current;
        listGenerationTasks(200, undefined, undefined, controller.signal)
            .then(async (all) => {
                const own = all
                    .map((task) => ({ task, kind: audioStudioTaskKind(task.clientContext?.artifactType) }))
                    .filter((item): item is { task: GenerationTask; kind: TaskKind } => item.kind !== null)
                    .slice(0, RECENT_LIMIT);
                // 详情接口不带 clientContext：标题取自列表里的任务上下文，详情只补 resultJson。
                const detailed = await Promise.all(
                    own.map(async (item) => {
                        const title = item.task.clientContext?.assetTitle || audioStudioTaskLabel(item.kind);
                        if (item.task.status !== "succeeded") return { ...item, title };
                        const detail = await queryGenerationTask(item.task.id, { signal: controller.signal }).catch(() => item.task);
                        return { ...item, title, task: { ...detail, clientContext: item.task.clientContext } };
                    }),
                );
                if (controller.signal.aborted) return;
                setTasks((current) => {
                    const known = new Set(current.map((item) => item.task.id));
                    return [...current, ...detailed.filter((item) => !known.has(item.task.id))];
                });
                detailed.filter((item) => isActive(item.task)).forEach((item) => watchTask(item.task));
            })
            .catch(() => undefined)
            .finally(() => !controller.signal.aborted && setRecentLoading(false));
        return () => {
            controller.abort();
            map.forEach((watcher) => watcher.abort());
            map.clear();
        };
    }, [watchTask]);

    const current = tasks.find((item) => item.task.id === currentId);
    const sourceOptions = useMemo(
        () =>
            tasks
                .filter((item) => item.kind !== "speech" && item.kind !== "lyrics" && item.kind !== "stems" && item.task.status === "succeeded" && item.task.providerRequestId)
                .flatMap((item) =>
                    parseAudioStudioResult(item.task.resultJson).outputs.map((output) => ({
                        value: musicSourceId(item.task.providerRequestId, output.index),
                        label: `${item.title} · 第 ${output.index + 1} 首`,
                    })),
                )
                .filter((option) => option.value),
        [tasks],
    );

    const submit = async () => {
        if (submitting) return;
        let model: AudioStudioModel | undefined;
        let prompt = "";
        let title = "";
        let kind: TaskKind = "speech";
        let providerOptions: Record<string, unknown> | undefined;
        if (tab === "speech") {
            model = speechModel;
            prompt = speechText.trim();
            if (!model) return void message.warning("暂无可用的语音模型");
            if (!prompt) return void message.warning("请填写配音文案");
            if (maxChars > 0 && [...prompt].length > maxChars) return void message.warning(`配音文案最多 ${maxChars} 字`);
            title = prompt.slice(0, 24);
        } else {
            model = musicModel;
            kind = activeMusicTask;
            if (!model) return void message.warning("当前模型不支持该功能");
            const request = buildMusicRequest(activeMusicTask, form);
            if ("error" in request) return void message.warning(request.error);
            prompt = request.prompt;
            title = request.title;
            providerOptions = { [model.protocol]: request.options };
        }
        setSubmitting(true);
        try {
            const taskConfig = {
                ...config,
                model: model.value,
                audioModel: model.value,
                audioMode: "tts",
                audioVoice: tab === "speech" ? voice : "",
                audioFormat: tab === "speech" ? format : "",
                audioSpeed: tab === "speech" && model.audio.speed?.supported ? String(speed) : "",
                audioInstructions: tab === "speech" ? instructions.trim() : "",
            };
            const input = await prepareBackendGenerationTask({
                mode: "audio",
                prompt,
                config: taskConfig,
                metadata: { source: "audio-studio", audioStudioTask: kind, assetTitle: title, ...(providerOptions ? { providerOptions } : {}) },
            });
            const created = await createGenerationTask(input);
            upsertTask(created, { kind, title });
            setCurrentId(created.id);
            watchTask(created);
            window.dispatchEvent(new CustomEvent("wallet:updated"));
        } catch (error) {
            message.error(errorText(error, "提交失败，请稍后重试"));
        } finally {
            setSubmitting(false);
        }
    };

    const writeLyricsForMe = () => {
        setMusicTask("lyrics");
        if (!form.lyricsTopic.trim() && form.description.trim()) patchForm({ lyricsTopic: form.description.trim() });
    };

    const fillLyrics = (text: string) => {
        const parsed = parseLyrics(text);
        patchForm({ lyrics: lyricsBody(parsed) || text.trim(), title: parsed.title || form.title, instrumental: false });
        setMusicTask("generate");
        setTab("music");
        message.success("歌词已回填到生成音乐");
    };

    const useAsSource = (sourceId: string, task: AudioMusicTask) => {
        patchForm({ sourceId });
        setMusicTask(task);
        setTab("music");
    };

    const price = tab === "speech" ? speechModel?.unitPriceMicrocredits : musicModel?.unitPriceMicrocredits;
    const actionLabel = tab === "speech" ? "文字转语音" : MUSIC_TASKS.find((item) => item.task === activeMusicTask)?.label || "生成";
    const noModels = tab === "speech" ? !speechModels.length : !musicFamilies.length;
    const catalogLoading = catalogStatus === "loading" || catalogStatus === "idle";
    const sourceTasks = (family?.tasks || []).filter((task) => SOURCE_TASKS.has(task));

    const storageNotice = (
        <div className="as-topbar-notice" role="note">
            <Clock3 aria-hidden />
            <strong>存储</strong>
            <span>生成的音频自动保存到资产库，可随时试听和下载</span>
        </div>
    );

    return (
        <WorkspacePage fluid scroll={false} className="as-page">
            {topBarMount ? createPortal(storageNotice, topBarMount) : null}
            <div className="as-shell">
                <aside className="as-panel" aria-label="音频创作面板">
                    <header className="as-panel-head">
                        <h1>音频工作室</h1>
                    </header>
                    <div className="as-panel-scroll">
                        <div className="as-tabs" role="tablist" aria-label="创作类型">
                            <button type="button" role="tab" aria-selected={tab === "speech"} className="as-tab" onClick={() => setTab("speech")}>
                                <Mic aria-hidden />
                                文字转语音
                            </button>
                            <button type="button" role="tab" aria-selected={tab === "music"} className="as-tab" onClick={() => setTab("music")}>
                                <Music2 aria-hidden />
                                音乐创作
                            </button>
                        </div>

                        {noModels ? (
                            <div className="as-empty-models">{catalogLoading ? "正在读取模型…" : tab === "speech" ? "暂无可用的语音合成模型，请联系管理员开通" : "暂无可用的音乐模型，请联系管理员开通"}</div>
                        ) : tab === "speech" && speechModel ? (
                            <>
                                <Field label="生成模型">
                                    <ModelCard
                                        name={speechModel.displayName}
                                        tag={speechTag(speechModel)}
                                        icon={<Mic />}
                                        description={speechModel.description}
                                        value={speechModel.value}
                                        onChange={setSpeechValue}
                                        models={speechModels.map((item) => ({ value: item.value, label: item.displayName, price: formatCredits(item.unitPriceMicrocredits), description: item.description }))}
                                    />
                                </Field>
                                <Field label="配音文案" aside={maxChars > 0 ? `${[...speechText].length} / ${maxChars}` : `${[...speechText].length} 字`}>
                                    <Input.TextArea
                                        className="as-textarea"
                                        value={speechText}
                                        onChange={(event) => setSpeechText(event.target.value)}
                                        autoSize={{ minRows: 6, maxRows: 14 }}
                                        placeholder="输入要朗读的文字"
                                        status={maxChars > 0 && [...speechText].length > maxChars ? "error" : undefined}
                                    />
                                </Field>
                                <div className="as-grid-2">
                                    {voices.length || speechModel.audio.allowCustomVoice ? (
                                        <Field label="声音">
                                            <Select
                                                className="as-select"
                                                value={voice || undefined}
                                                onChange={setVoice}
                                                options={voices}
                                                showSearch
                                                optionFilterProp="label"
                                                placeholder="选择音色"
                                                popupMatchSelectWidth={false}
                                                notFoundContent="没有匹配的音色"
                                            />
                                        </Field>
                                    ) : null}
                                    {formats.length ? (
                                        <Field label="输出格式">
                                            <Select className="as-select" value={format || undefined} onChange={setFormat} options={formats} />
                                        </Field>
                                    ) : null}
                                </div>
                                {speechModel.audio.speed?.supported ? (
                                    <Field label="语速" aside={<b>{speed.toFixed(2)}×</b>}>
                                        <Slider className="as-slider" min={speechModel.audio.speed.min} max={speechModel.audio.speed.max} step={0.05} value={speed} onChange={setSpeed} tooltip={{ formatter: (value) => `${value}×` }} />
                                    </Field>
                                ) : null}
                                {speechModel.audio.instructionsSupported ? (
                                    <Field label="语气指令" aside="可选">
                                        <Input className="as-input" value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="如：温柔、放慢语速、带一点笑意" maxLength={500} />
                                    </Field>
                                ) : null}
                            </>
                        ) : family ? (
                            <>
                                <Field label="生成模型">
                                    <ModelCard
                                        name={family.name}
                                        tag={family.tasks.length > 1 ? "多项能力" : undefined}
                                        icon={<Music2 />}
                                        description={family.description}
                                        value={family.key}
                                        onChange={setFamilyKey}
                                        models={musicFamilies.map((item) => ({
                                            value: item.key,
                                            label: item.name,
                                            price: formatCredits(musicModelForTask(item, "generate")?.unitPriceMicrocredits || item.models[0]?.unitPriceMicrocredits || 0),
                                            description: item.description,
                                        }))}
                                    />
                                </Field>
                                <Field label={`${family.name} 功能`} aside="同一模型，不同任务">
                                    <div className="as-task-grid" role="radiogroup" aria-label="音乐功能">
                                        {family.tasks.map((task) => {
                                            const Icon = TASK_ICONS[task];
                                            const meta = MUSIC_TASKS.find((item) => item.task === task)!;
                                            return (
                                                <button key={task} type="button" role="radio" aria-checked={task === activeMusicTask} className="as-task" aria-label={meta.label} title={meta.hint} onClick={() => setMusicTask(task)}>
                                                    <Icon aria-hidden />
                                                    {meta.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </Field>

                                {activeMusicTask === "lyrics" ? (
                                    <>
                                        <Field label="歌词创作主题" aside={`${[...form.lyricsTopic].length} / 3000`}>
                                            <Input.TextArea
                                                className="as-textarea"
                                                value={form.lyricsTopic}
                                                maxLength={3000}
                                                onChange={(event) => patchForm({ lyricsTopic: event.target.value })}
                                                autoSize={{ minRows: 8, maxRows: 16 }}
                                                placeholder="描述歌曲主题、故事和想表达的情绪"
                                            />
                                        </Field>
                                        <div className={cn("as-advanced", advancedOpen && "is-open")}>
                                            <button type="button" className="as-advanced-toggle" aria-expanded={advancedOpen} onClick={() => setAdvancedOpen((open) => !open)}>
                                                <SlidersHorizontal aria-hidden />
                                                高级设置
                                                <ChevronDown className="as-advanced-chevron" aria-hidden />
                                            </button>
                                            {advancedOpen ? (
                                                <div className="as-advanced-body">
                                                    <Field label="情绪">
                                                        <Input className="as-input" value={form.lyricsMood} onChange={(event) => patchForm({ lyricsMood: event.target.value })} placeholder="如：热血、治愈、怀旧" maxLength={60} />
                                                    </Field>
                                                    <Field label="语言">
                                                        <Select
                                                            className="as-select"
                                                            value={form.lyricsLanguage || ""}
                                                            onChange={(value) => patchForm({ lyricsLanguage: value })}
                                                            options={[
                                                                { value: "", label: "自动" },
                                                                { value: "中文", label: "中文" },
                                                                { value: "英文", label: "英文" },
                                                                { value: "粤语", label: "粤语" },
                                                                { value: "日文", label: "日文" },
                                                            ]}
                                                        />
                                                    </Field>
                                                    <Field label="结构">
                                                        <Input className="as-input" value={form.lyricsStructure} onChange={(event) => patchForm({ lyricsStructure: event.target.value })} placeholder="如：主歌-副歌-主歌-副歌-桥段-副歌" maxLength={120} />
                                                    </Field>
                                                </div>
                                            ) : null}
                                        </div>
                                    </>
                                ) : null}

                                {activeMusicTask === "generate" ? (
                                    <>
                                        <Field label="音乐描述">
                                            <Input.TextArea
                                                className="as-textarea"
                                                value={form.description}
                                                maxLength={3000}
                                                onChange={(event) => patchForm({ description: event.target.value })}
                                                autoSize={{ minRows: 4, maxRows: 10 }}
                                                placeholder="描述风格、乐器、情绪和段落变化"
                                            />
                                        </Field>
                                        <Field
                                            label="歌词"
                                            aside={
                                                family.tasks.includes("lyrics") ? (
                                                    <button type="button" className="as-link" onClick={writeLyricsForMe} disabled={form.instrumental}>
                                                        帮我写歌词
                                                    </button>
                                                ) : undefined
                                            }
                                        >
                                            <Input.TextArea
                                                className="as-textarea as-lyrics-input"
                                                value={form.instrumental ? "" : form.lyrics}
                                                disabled={form.instrumental}
                                                maxLength={family.lyricsMaxChars || 5000}
                                                onChange={(event) => patchForm({ lyrics: event.target.value })}
                                                autoSize={{ minRows: 6, maxRows: 16 }}
                                                placeholder={form.instrumental ? "纯音乐不需要歌词" : "[Verse 1]\n路灯把影子拉长\n夜风穿过安静的街巷\n\n[Chorus]\n等天亮，等一束光\n\n留空则由 AI 作词"}
                                            />
                                        </Field>
                                        <div className="as-switch-row">
                                            <span>
                                                <strong>纯音乐</strong>
                                                <em>不要人声</em>
                                            </span>
                                            <Switch size="small" checked={form.instrumental} onChange={(checked) => patchForm({ instrumental: checked })} aria-label="纯音乐" />
                                        </div>
                                        <div className="as-grid-2">
                                            <Field label="BPM（每分钟节拍数）">
                                                <Input className="as-input" inputMode="numeric" value={form.bpm} onChange={(event) => patchForm({ bpm: event.target.value.replace(/[^\d]/g, "").slice(0, 3) })} placeholder="自动，如 108" />
                                            </Field>
                                            <Field
                                                label={
                                                    <>
                                                        <Clock3 className="as-inline-icon" aria-hidden />
                                                        时长
                                                    </>
                                                }
                                            >
                                                <Select
                                                    className="as-select"
                                                    value={musicSecondsAllowed(form) ? form.seconds : ""}
                                                    disabled={!musicSecondsAllowed(form)}
                                                    onChange={(value) => patchForm({ seconds: value })}
                                                    options={[
                                                        { value: "", label: musicSecondsAllowed(form) ? "自动" : "填写歌词或纯音乐后可选" },
                                                        ...[30, 60, 90, 120, 180, 240]
                                                            .filter((value) => value >= (family.seconds.min || 0) && (!family.seconds.max || value <= family.seconds.max))
                                                            .map((value) => ({ value: String(value), label: `${value} 秒` })),
                                                    ]}
                                                />
                                            </Field>
                                        </div>
                                        <div className={cn("as-advanced", advancedOpen && "is-open")}>
                                            <button type="button" className="as-advanced-toggle" aria-expanded={advancedOpen} onClick={() => setAdvancedOpen((open) => !open)}>
                                                <SlidersHorizontal aria-hidden />
                                                标题、风格与人声
                                                <ChevronDown className="as-advanced-chevron" aria-hidden />
                                            </button>
                                            {advancedOpen ? (
                                                <div className="as-advanced-body">
                                                    <Field label="歌曲标题">
                                                        <Input className="as-input" value={form.title} onChange={(event) => patchForm({ title: event.target.value })} placeholder="可选" maxLength={80} />
                                                    </Field>
                                                    <Field label="风格标签">
                                                        <Input className="as-input" value={form.style} onChange={(event) => patchForm({ style: event.target.value })} placeholder="如：city pop, 钢琴, 治愈" maxLength={300} />
                                                    </Field>
                                                    <Field label="不想要的风格">
                                                        <Input className="as-input" value={form.negativeStyle} onChange={(event) => patchForm({ negativeStyle: event.target.value })} placeholder="如：重金属, 说唱" maxLength={300} />
                                                    </Field>
                                                    <Field label="人声">
                                                        <Select
                                                            className="as-select"
                                                            value={form.vocalGender}
                                                            disabled={form.instrumental}
                                                            onChange={(value) => patchForm({ vocalGender: value })}
                                                            options={[
                                                                { value: "", label: "自动" },
                                                                { value: "female", label: "女声" },
                                                                { value: "male", label: "男声" },
                                                            ]}
                                                        />
                                                    </Field>
                                                </div>
                                            ) : null}
                                        </div>
                                    </>
                                ) : null}

                                {SOURCE_TASKS.has(activeMusicTask) ? (
                                    <>
                                        <Field label="源音乐" aside="来自最近创作">
                                            <Select
                                                className="as-select"
                                                value={form.sourceId || undefined}
                                                onChange={(value) => patchForm({ sourceId: value })}
                                                options={sourceOptions}
                                                placeholder={sourceOptions.length ? "选择一首已生成的歌曲" : "先生成一首歌曲"}
                                                notFoundContent="还没有可用的歌曲"
                                            />
                                        </Field>
                                        {activeMusicTask === "extend" ? (
                                            <>
                                                <Field label="从第几秒开始延伸" aside="留空从结尾继续">
                                                    <Input className="as-input" inputMode="decimal" value={form.continueAt} onChange={(event) => patchForm({ continueAt: event.target.value.replace(/[^\d.]/g, "").slice(0, 6) })} placeholder="如 60" />
                                                </Field>
                                                <Field label="延伸部分的歌词" aside="可选">
                                                    <Input.TextArea className="as-textarea" value={form.lyrics} onChange={(event) => patchForm({ lyrics: event.target.value })} autoSize={{ minRows: 4, maxRows: 10 }} placeholder="[Bridge]\n…" />
                                                </Field>
                                            </>
                                        ) : null}
                                        {activeMusicTask === "cover" ? (
                                            <Field label="改编成什么风格">
                                                <Input.TextArea
                                                    className="as-textarea"
                                                    value={form.coverStyle}
                                                    onChange={(event) => patchForm({ coverStyle: event.target.value })}
                                                    autoSize={{ minRows: 3, maxRows: 8 }}
                                                    placeholder="如：爵士钢琴三重奏，慵懒女声"
                                                    maxLength={300}
                                                />
                                            </Field>
                                        ) : null}
                                        {activeMusicTask === "stems" ? <p className="as-note">把所选歌曲拆成人声和伴奏两条音轨。</p> : null}
                                    </>
                                ) : null}
                            </>
                        ) : null}
                    </div>
                    <footer className="as-panel-foot">
                        <Button type="primary" size="large" block className="as-submit" icon={submitting ? <LoaderCircle className="as-spin" /> : <WandSparkles />} disabled={noModels || submitting || (tab === "music" && !musicModel)} onClick={submit}>
                            {actionLabel}
                            {price !== undefined ? ` · ${formatCredits(price)} 积分` : ""}
                        </Button>
                        <p>提交后将预扣积分，任务失败会自动退回</p>
                    </footer>
                </aside>

                <section className="as-main" aria-label="结果与最近创作">
                    <div className="as-stage">
                        <ResultStage tab={tab} musicTask={activeMusicTask} familyName={family?.name || ""} current={current} sourceTasks={sourceTasks} onFillLyrics={fillLyrics} onUseAsSource={useAsSource} />
                    </div>
                    <div className="as-recent">
                        <header className="as-recent-head">
                            <div>
                                <h2>最近创作</h2>
                                <p>延伸和替换产物可继续作为新源音乐</p>
                            </div>
                            <div className="as-recent-actions">
                                <span className="as-recent-count">
                                    <AudioLines aria-hidden />
                                    {tasks.length} 条
                                </span>
                                <Button size="small" icon={<History />} onClick={() => navigate("/tasks")}>
                                    历史记录
                                </Button>
                            </div>
                        </header>
                        <div className="as-recent-list">
                            {recentLoading && !tasks.length ? (
                                <div className="as-recent-empty">
                                    <LoaderCircle className="as-spin" aria-hidden />
                                    正在读取最近创作
                                </div>
                            ) : !tasks.length ? (
                                <div className="as-recent-empty">还没有作品，生成后会出现在这里</div>
                            ) : (
                                tasks.map((item) => {
                                    const Icon = item.kind === "speech" ? Mic : TASK_ICONS[item.kind];
                                    const status = item.task.status;
                                    return (
                                        <button key={item.task.id} type="button" className={cn("as-recent-item", item.task.id === currentId && "is-current")} aria-pressed={item.task.id === currentId} onClick={() => setCurrentId(item.task.id)}>
                                            <span className="as-recent-icon" data-kind={item.kind}>
                                                <Icon aria-hidden />
                                            </span>
                                            <span className="as-recent-copy">
                                                <strong>{item.title}</strong>
                                                <span>
                                                    {audioStudioTaskLabel(item.kind)} · {relativeTime(item.task.createdAt)}
                                                </span>
                                            </span>
                                            <span className="as-recent-status" data-status={status}>
                                                {isActive(item.task) ? (
                                                    <>
                                                        <LoaderCircle className="as-spin" aria-hidden />
                                                        生成中
                                                    </>
                                                ) : status === "succeeded" ? (
                                                    "已完成"
                                                ) : status === "cancelled" ? (
                                                    "已取消"
                                                ) : (
                                                    "失败"
                                                )}
                                            </span>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </section>
            </div>
        </WorkspacePage>
    );
}

function ResultStage({
    tab,
    musicTask,
    familyName,
    current,
    sourceTasks,
    onFillLyrics,
    onUseAsSource,
}: {
    tab: StudioTab;
    musicTask: AudioMusicTask;
    familyName: string;
    current?: StudioTask;
    sourceTasks: AudioMusicTask[];
    onFillLyrics: (text: string) => void;
    onUseAsSource: (sourceId: string, task: AudioMusicTask) => void;
}) {
    const { message } = App.useApp();
    const [elapsed, setElapsed] = useState(0);
    const task = current?.task;
    const running = task ? isActive(task) : false;
    useEffect(() => {
        if (!task || !running) return;
        const started = Date.parse(task.createdAt) || Date.now();
        const tick = () => setElapsed(Math.max(0, Math.round((Date.now() - started) / 1000)));
        tick();
        const timer = window.setInterval(tick, 1000);
        return () => window.clearInterval(timer);
    }, [task?.id, task?.createdAt, running]);

    const result = useMemo(() => parseAudioStudioResult(task?.resultJson), [task?.resultJson]);
    const lyricsMode = current ? current.kind === "lyrics" : tab === "music" && musicTask === "lyrics";

    if (!current || !task) {
        if (lyricsMode) {
            return (
                <LyricsShell familyName={familyName}>
                    <div className="as-lyrics-empty">
                        <FilePenLine aria-hidden />
                        <strong>描述歌曲主题、风格与情绪</strong>
                        <span>生成结果包含标题和分段歌词，可继续编辑后用于成曲</span>
                    </div>
                </LyricsShell>
            );
        }
        return (
            <div className="as-stage-empty">
                <Headphones aria-hidden />
                <span>音频将在这里试听</span>
            </div>
        );
    }

    const header = (
        <header className="as-result-head">
            <span className="as-chip">
                <Sparkles aria-hidden />
                {audioStudioTaskLabel(current.kind)}
            </span>
            <h2 title={current.title}>{current.title}</h2>
            <p>
                {relativeTime(task.createdAt)}
                {task.billing ? ` · ${task.billing.status === "refunded" ? "积分已退回" : `${formatCredits(task.billing.chargedMicrocredits ?? task.billing.amountMicrocredits)} 积分`}` : ""}
            </p>
        </header>
    );

    if (running) {
        return (
            <div className="as-result">
                {header}
                <div className="as-progress">
                    <div className="as-progress-wave" aria-hidden>
                        {Array.from({ length: 24 }, (_, index) => (
                            <i key={index} style={{ animationDelay: `${(index % 8) * 0.12}s` }} />
                        ))}
                    </div>
                    <strong>{task.status === "queued" ? "排队中" : current.kind === "lyrics" ? "正在创作歌词" : current.kind === "speech" ? "正在合成语音" : "正在生成音乐"}</strong>
                    <span>
                        已用时 {formatClock(elapsed)}
                        {current.kind !== "speech" && current.kind !== "lyrics" ? " · 音乐通常需要 1–3 分钟" : ""}
                    </span>
                </div>
            </div>
        );
    }

    if (task.status !== "succeeded") {
        return (
            <div className="as-result">
                {header}
                <div className="as-failed" role="alert">
                    <strong>{task.status === "cancelled" ? "任务已取消" : "生成失败"}</strong>
                    <span>{task.error || "上游返回失败"}</span>
                    <em>{task.billing?.status === "refunded" || !task.billing ? "预扣的积分已自动退回" : "积分状态以账单为准"}</em>
                </div>
            </div>
        );
    }

    if (current.kind === "lyrics") {
        const text = result.text;
        const parsed = parseLyrics(text);
        return (
            <LyricsShell familyName={familyName}>
                {text ? (
                    <div className="as-lyrics-sheet">
                        <div className="as-lyrics-actions">
                            <Button type="primary" icon={<Repeat2 />} onClick={() => onFillLyrics(text)}>
                                回填到生成音乐
                            </Button>
                            <Button
                                icon={<Copy />}
                                onClick={() =>
                                    navigator.clipboard
                                        .writeText(text)
                                        .then(() => message.success("歌词已复制"))
                                        .catch(() => message.error("复制失败"))
                                }
                            >
                                复制
                            </Button>
                        </div>
                        <h3>{parsed.title || current.title}</h3>
                        {parsed.sections.map((section, index) => (
                            <section key={index} className="as-lyrics-section">
                                {section.label ? <span className="as-lyrics-tag">{section.label}</span> : null}
                                {section.lines.map((line, lineIndex) => (
                                    <p key={lineIndex}>{line}</p>
                                ))}
                            </section>
                        ))}
                    </div>
                ) : (
                    <div className="as-lyrics-empty">
                        <strong>没有返回歌词</strong>
                    </div>
                )}
            </LyricsShell>
        );
    }

    const isMusic = current.kind !== "speech";
    return (
        <div className="as-result">
            {header}
            <div className="as-outputs">
                {result.outputs.length ? (
                    result.outputs.map((output) => {
                        const sourceId = isMusic && current.kind !== "stems" ? musicSourceId(task.providerRequestId, output.index) : "";
                        const label = current.kind === "stems" ? (output.index === 0 ? "人声" : output.index === 1 ? "伴奏" : `音轨 ${output.index + 1}`) : result.outputs.length > 1 ? `第 ${output.index + 1} 首` : undefined;
                        return (
                            <AudioPlayer
                                key={`${task.id}:${output.index}`}
                                output={output}
                                title={label ? `${current.title} · ${label}` : current.title}
                                subtitle={output.mimeType ? fileExtension(output.mimeType).toUpperCase() : undefined}
                                actions={
                                    sourceId && sourceTasks.length ? (
                                        <Select
                                            size="small"
                                            className="as-source-action"
                                            placeholder="作为源音乐"
                                            value={null}
                                            popupMatchSelectWidth={false}
                                            onChange={(task: AudioMusicTask) => onUseAsSource(sourceId, task)}
                                            options={sourceTasks.map((item) => ({ value: item, label: MUSIC_TASKS.find((meta) => meta.task === item)?.label || item }))}
                                        />
                                    ) : undefined
                                }
                            />
                        );
                    })
                ) : (
                    <div className="as-failed">
                        <strong>没有可试听的音频</strong>
                        <span>任务已完成，但结果里没有音频文件</span>
                        <Button size="small" icon={<RotateCcw />} onClick={() => window.location.reload()}>
                            刷新
                        </Button>
                    </div>
                )}
            </div>
            {isMusic && result.text ? (
                <details className="as-song-lyrics">
                    <summary>歌词</summary>
                    <pre>{result.text}</pre>
                </details>
            ) : null}
        </div>
    );
}

function LyricsShell({ familyName, children }: { familyName: string; children: ReactNode }) {
    return (
        <div className="as-result as-lyrics-board">
            <header className="as-result-head">
                <span className="as-chip">
                    <Sparkles aria-hidden />
                    {familyName ? `${familyName} 歌词创作` : "歌词创作"}
                </span>
                <h2>歌词创作台</h2>
                <p>异步生成完成后可直接回填到音乐生成</p>
            </header>
            {children}
        </div>
    );
}

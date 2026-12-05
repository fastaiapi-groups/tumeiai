// tumeiai: 音频工作室的模型目录、请求字段和结果解析。只读后台渠道模型目录（/api/model-catalog 已写入 config.channels），
// 按模型能力（capabilityConfig.audio）动态得出语音合成模型与音乐模型，不在前端写死模型表。

import { doubaoAudioFormatOptions, doubaoAudioVoiceOptions, miniMaxAudioFormatOptions, miniMaxAudioVoiceOptions, openAIAudioFormatOptions, openAIAudioVoiceOptions, qwenAudioVoiceOptions } from "@/lib/audio-generation";
import { defaultAudioCapabilityConfig, type AudioCapabilityConfig } from "@/lib/model-capabilities";
import { encodeChannelModel, type AiConfig } from "@/stores/use-config-store";

/** new-api 音频标准接口 metadata.task（音频通用标准接口文档 §4.2）；replace、video 预留给以后声明的型号。 */
export type AudioMusicTask = "generate" | "lyrics" | "extend" | "replace" | "cover" | "stems" | "video";

export type AudioMusicCapability = {
    family?: string;
    familyName?: string;
    tasks: string[];
    seconds?: { min: number; max: number };
    outputsPerTask?: number;
    lyricsMaxChars?: number;
};

export type AudioStudioModel = {
    value: string;
    channelId: string;
    model: string;
    displayName: string;
    description: string;
    icon: string;
    tags: Array<{ text: string; color?: string }>;
    protocol: string;
    billingMode: string;
    unitPriceMicrocredits: number;
    audio: AudioCapabilityConfig;
};

export type AudioMusicFamily = {
    key: string;
    name: string;
    description: string;
    icon: string;
    tags: Array<{ text: string; color?: string }>;
    models: AudioStudioModel[];
    tasks: AudioMusicTask[];
    seconds: { min: number; max: number };
    outputsPerTask: number;
    lyricsMaxChars: number;
};

export const MUSIC_TASKS: Array<{ task: AudioMusicTask; label: string; hint: string }> = [
    { task: "generate", label: "生成音乐", hint: "描述风格或填写歌词，生成完整歌曲" },
    { task: "lyrics", label: "生成歌词", hint: "输入主题，生成带标题和分段的歌词" },
    { task: "extend", label: "音乐延伸", hint: "从指定时间点继续往后写" },
    { task: "replace", label: "片段替换", hint: "重写歌曲中的一段" },
    { task: "cover", label: "Cover 改编", hint: "保留旋律，换一种风格重新演绎" },
    { task: "stems", label: "词曲分离", hint: "把人声和伴奏拆成两轨" },
    { task: "video", label: "音乐视频", hint: "为歌曲生成配套视频" },
];

/** 需要一首已有歌曲作为源音乐的任务。 */
export const SOURCE_TASKS: ReadonlySet<AudioMusicTask> = new Set(["extend", "replace", "cover", "stems", "video"]);

function numberValue(value: unknown) {
    const number = typeof value === "number" ? value : Number(value);
    return Number.isFinite(number) ? number : 0;
}

/** 从渠道模型目录收集音频工作室可用的模型：语音合成模型逐个列出，音乐模型按 family 归成一张卡片。 */
export function collectAudioStudioModels(config: Pick<AiConfig, "channels">) {
    const speech: AudioStudioModel[] = [];
    const musicModels: AudioStudioModel[] = [];
    for (const channel of config.channels) {
        if (channel.enabled === false) continue;
        for (const cost of channel.modelCosts || []) {
            if (cost.capability !== "audio" || cost.available === false || !channel.models.includes(cost.model)) continue;
            const audio = (cost.capabilityConfig?.audio as AudioCapabilityConfig | undefined) || defaultAudioCapabilityConfig(cost.protocol);
            const item: AudioStudioModel = {
                value: encodeChannelModel(channel.id, cost.model),
                channelId: channel.id,
                model: cost.model,
                displayName: cost.displayName?.trim() || cost.model,
                description: cost.description?.trim() || "",
                icon: cost.icon || "",
                tags: Array.isArray(cost.tags) ? cost.tags.filter((tag) => tag?.text) : [],
                protocol: String(cost.protocol || channel.interfaceType || ""),
                billingMode: cost.billingMode,
                unitPriceMicrocredits: numberValue(cost.unitPriceMicrocredits),
                audio,
            };
            if (audio.music?.tasks?.length) musicModels.push(item);
            else if (cost.billingMode === "fixed_request" || cost.billingMode === "per_second") speech.push(item);
        }
    }
    const families = new Map<string, AudioMusicFamily>();
    for (const model of musicModels) {
        const music = model.audio.music!;
        const key = `${model.channelId}::${music.family?.trim() || model.model}`;
        const family = families.get(key) || {
            key,
            name: music.familyName?.trim() || model.displayName,
            description: model.description,
            icon: model.icon,
            tags: model.tags,
            models: [],
            tasks: [],
            seconds: { min: 0, max: 0 },
            outputsPerTask: 0,
            lyricsMaxChars: 0,
        };
        family.models.push(model);
        if (!family.description && model.description) family.description = model.description;
        if (music.seconds?.max) family.seconds = { min: Math.max(family.seconds.min, music.seconds.min || 0), max: Math.max(family.seconds.max, music.seconds.max) };
        family.outputsPerTask = Math.max(family.outputsPerTask, music.outputsPerTask || 0);
        if (music.lyricsMaxChars) family.lyricsMaxChars = family.lyricsMaxChars ? Math.min(family.lyricsMaxChars, music.lyricsMaxChars) : music.lyricsMaxChars;
        families.set(key, family);
    }
    const music = [...families.values()].map((family) => {
        const declared = new Set(family.models.flatMap((model) => model.audio.music?.tasks || []));
        return { ...family, tasks: MUSIC_TASKS.map((item) => item.task).filter((task) => declared.has(task)) };
    });
    return { speech, music };
}

/** 某个音乐任务由家族里声明了该任务的型号执行（各任务可以分别定价）。 */
export function musicModelForTask(family: AudioMusicFamily | undefined, task: AudioMusicTask) {
    return family?.models.find((model) => model.audio.music?.tasks.includes(task));
}

const knownVoiceLabels = new Map<string, string>([...openAIAudioVoiceOptions, ...doubaoAudioVoiceOptions, ...miniMaxAudioVoiceOptions, ...qwenAudioVoiceOptions].map((item) => [item.value, item.label]));

export function voiceOptions(audio: AudioCapabilityConfig) {
    return (audio.voices || []).map((value) => ({ value, label: audio.voiceNames?.[value]?.trim() || knownVoiceLabels.get(value) || value }));
}

const formatLabels = new Map<string, string>([...openAIAudioFormatOptions, ...doubaoAudioFormatOptions, ...miniMaxAudioFormatOptions].map((item) => [item.value, item.label]));

export function formatOptions(audio: AudioCapabilityConfig) {
    return (audio.formats || []).map((value) => ({ value, label: formatLabels.get(value) || value.toUpperCase() }));
}

/** 积分：1 积分 = 1,000,000 微积分；最多保留 4 位小数。 */
export function formatCredits(microcredits: number) {
    const credits = Math.max(0, microcredits) / 1_000_000;
    return String(Number(credits.toFixed(credits >= 1 ? 2 : 4)));
}

export type MusicForm = {
    description: string;
    lyrics: string;
    title: string;
    style: string;
    negativeStyle: string;
    instrumental: boolean;
    vocalGender: "" | "male" | "female";
    bpm: string;
    seconds: string;
    lyricsTopic: string;
    lyricsMood: string;
    lyricsLanguage: string;
    lyricsStructure: string;
    sourceId: string;
    continueAt: string;
    coverStyle: string;
};

export const emptyMusicForm: MusicForm = {
    description: "温暖治愈的城市流行乐，钢琴主奏，轻柔鼓点，副歌逐渐明亮",
    lyrics: "",
    title: "",
    style: "",
    negativeStyle: "",
    instrumental: false,
    vocalGender: "",
    bpm: "",
    seconds: "",
    lyricsTopic: "一首关于坚持与重新出发的城市摇滚歌曲",
    lyricsMood: "",
    lyricsLanguage: "",
    lyricsStructure: "",
    sourceId: "",
    continueAt: "",
    coverStyle: "",
};

/** 风格标签：用户填写的标签 + BPM（标准接口没有 bpm 字段，按惯例写进 style）。 */
export function musicStyle(form: Pick<MusicForm, "style" | "bpm">) {
    const bpm = Number(form.bpm);
    const parts = [form.style.trim(), Number.isInteger(bpm) && bpm >= 40 && bpm <= 240 ? `${bpm} BPM` : ""].filter(Boolean);
    return parts.join(", ");
}

/** 写歌词的提示：主题 + 高级设置（情绪、语言、结构）。标准接口写歌词只收 prompt。 */
export function lyricsPrompt(form: Pick<MusicForm, "lyricsTopic" | "lyricsMood" | "lyricsLanguage" | "lyricsStructure">) {
    const extras = [form.lyricsMood.trim() && `情绪：${form.lyricsMood.trim()}`, form.lyricsLanguage.trim() && `语言：${form.lyricsLanguage.trim()}`, form.lyricsStructure.trim() && `结构：${form.lyricsStructure.trim()}`].filter(Boolean);
    return [form.lyricsTopic.trim(), ...extras].filter(Boolean).join("\n");
}

/** 时长只在给了歌词或纯音乐时有效（标准接口 §4.1）。 */
export function musicSecondsAllowed(form: Pick<MusicForm, "lyrics" | "instrumental">) {
    return form.instrumental || Boolean(form.lyrics.trim());
}

/** 组装发给音乐协议插件的标准字段（metadata.providerOptions.<协议>）。返回 null 表示缺少必填项，error 是原因。 */
export function buildMusicRequest(task: AudioMusicTask, form: MusicForm): { options: Record<string, unknown>; prompt: string; title: string } | { error: string } {
    const style = musicStyle(form);
    if (task === "lyrics") {
        const prompt = lyricsPrompt(form);
        if (!form.lyricsTopic.trim()) return { error: "请填写歌词创作主题" };
        return { options: { task, prompt }, prompt, title: `歌词 · ${form.lyricsTopic.trim().slice(0, 24)}` };
    }
    if (task === "generate") {
        const description = form.description.trim();
        const lyrics = form.instrumental ? "" : form.lyrics.trim();
        if (!description && !lyrics) return { error: "请填写音乐描述或歌词" };
        const seconds = Number(form.seconds);
        const options: Record<string, unknown> = {
            task,
            prompt: description,
            lyrics,
            style,
            negative_style: form.negativeStyle.trim(),
            title: form.title.trim(),
            instrumental: form.instrumental,
            vocal_gender: form.instrumental ? "" : form.vocalGender,
            ...(Number.isInteger(seconds) && seconds > 0 && musicSecondsAllowed(form) ? { seconds } : {}),
        };
        return { options, prompt: description || lyrics, title: form.title.trim() || description.slice(0, 24) || "新歌" };
    }
    if (!form.sourceId.trim()) return { error: "请先在「最近创作」里选一首歌作为源音乐" };
    if (task === "extend") {
        const continueAt = Number(form.continueAt);
        const options: Record<string, unknown> = { task, source_id: form.sourceId.trim(), prompt: form.description.trim(), lyrics: form.lyrics.trim(), style, title: form.title.trim(), ...(continueAt > 0 ? { continue_at: continueAt } : {}) };
        return { options, prompt: `音乐延伸 ${form.sourceId}`, title: form.title.trim() ? `${form.title.trim()}（延伸）` : "音乐延伸" };
    }
    if (task === "cover") {
        const coverStyle = [form.coverStyle.trim(), style].filter(Boolean).join(", ");
        if (!coverStyle && !form.description.trim()) return { error: "请填写想改编成的风格" };
        const options: Record<string, unknown> = { task, source_id: form.sourceId.trim(), prompt: form.description.trim(), style: coverStyle, title: form.title.trim() };
        return { options, prompt: `Cover 改编 ${form.sourceId}`, title: form.title.trim() ? `${form.title.trim()}（改编）` : "Cover 改编" };
    }
    if (task === "stems") return { options: { task, source_id: form.sourceId.trim() }, prompt: `词曲分离 ${form.sourceId}`, title: "词曲分离" };
    return { error: "当前模型暂不支持该功能" };
}

export type ParsedLyrics = { title: string; sections: Array<{ label: string; lines: string[] }> };

/** 解析歌词：[Title]/标题行作为标题，[Verse]/[Chorus] 等方括号行作为分段。 */
export function parseLyrics(text: string): ParsedLyrics {
    let title = "";
    const sections: ParsedLyrics["sections"] = [];
    let current: ParsedLyrics["sections"][number] | null = null;
    let titleNext = false;
    for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
        const line = raw.trim();
        if (!line) continue;
        if (!title) {
            if (titleNext) {
                title = line;
                titleNext = false;
                continue;
            }
            const tagged = /^\[(?:title|标题|歌名)\]\s*[:：]?\s*(.*)$/i.exec(line) || /^(?:title|标题|歌名)\s*[:：]\s*(.+)$/i.exec(line) || (!current ? /^#+\s*(.+)$/.exec(line) : null);
            if (tagged) {
                title = tagged[1].trim();
                titleNext = !title;
                continue;
            }
        }
        const section = /^\[([^\]]+)\]\s*(.*)$/.exec(line);
        if (section) {
            current = { label: section[1].trim(), lines: section[2] ? [section[2].trim()] : [] };
            sections.push(current);
            continue;
        }
        if (!current) {
            current = { label: "", lines: [] };
            sections.push(current);
        }
        current.lines.push(line);
    }
    return { title, sections: sections.filter((section) => section.label || section.lines.length) };
}

/** 回填到「生成音乐」的歌词正文：保留分段标记，去掉标题行。 */
export function lyricsBody(parsed: ParsedLyrics) {
    return parsed.sections.map((section) => [section.label ? `[${section.label}]` : "", ...section.lines].filter(Boolean).join("\n")).join("\n\n");
}

export type AudioStudioOutput = { url: string; storageKey?: string; mimeType?: string; durationMs?: number; index: number };
export type AudioStudioResult = { outputs: AudioStudioOutput[]; text: string };

/** 解析任务结果：audios（多首）优先，其次 audio；text 是歌词。 */
export function parseAudioStudioResult(resultJson?: string): AudioStudioResult {
    if (!resultJson) return { outputs: [], text: "" };
    let result: Record<string, unknown>;
    try {
        result = JSON.parse(resultJson) as Record<string, unknown>;
    } catch {
        return { outputs: [], text: "" };
    }
    const list = Array.isArray(result.audios) && result.audios.length ? result.audios : result.audio ? [result.audio] : [];
    const outputs = list
        .map((item, index) => {
            const media = (item || {}) as Record<string, unknown>;
            const url = String(media.url || media.dataUrl || "");
            return { url, storageKey: typeof media.storageKey === "string" ? media.storageKey : undefined, mimeType: typeof media.mimeType === "string" ? media.mimeType : undefined, durationMs: numberValue(media.durationMs) || undefined, index };
        })
        .filter((item) => item.url || item.storageKey);
    return { outputs, text: typeof result.text === "string" ? result.text : "" };
}

/** 续写、翻唱、分离引用之前音乐任务的产物：<上游任务 id>:<序号>（标准接口 §4.3）。 */
export function musicSourceId(providerRequestId: string | undefined, index: number) {
    const id = providerRequestId?.trim();
    return id ? `${id}:${index}` : "";
}

/** 任务列表 clientContext.artifactType = audio-studio:<任务>。 */
export function audioStudioTaskKind(artifactType?: string) {
    if (!artifactType?.startsWith("audio-studio:")) return null;
    const kind = artifactType.slice("audio-studio:".length);
    return (kind === "speech" || MUSIC_TASKS.some((item) => item.task === kind) ? kind : "speech") as "speech" | AudioMusicTask;
}

export function audioStudioTaskLabel(kind: "speech" | AudioMusicTask) {
    return kind === "speech" ? "文字转语音" : MUSIC_TASKS.find((item) => item.task === kind)?.label || "音乐创作";
}

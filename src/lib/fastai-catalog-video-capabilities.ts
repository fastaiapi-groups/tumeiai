// fastai: 自定义渠道拉取模型时，后端从上游 new-api 的 /api/pricing 读出各视频型号的 video_capabilities，
// 随目录以 videoCapabilities 返回。这里把它换算成画布使用的视频能力配置，规则与后端渠道价格同步
// （channel_price_sync_upstream_fastai.go 的 fastaiApplyUpstreamVideo）保持一致：只改上游声明的字段。
import { DEFAULT_VIDEO_PROMPT_MAX_CHARS, type VideoCapabilityConfig } from "@/lib/model-capabilities";

export type FastaiCatalogVideoCapabilities = {
    seconds: { min?: number; max?: number; values?: number[] };
    resolutions?: string[];
    defaultResolution?: string;
    ratios?: string[];
    images?: { min?: number; max?: number };
    videos?: { min?: number; max?: number };
    audios?: { min?: number; max?: number };
    /** 参考图、视频、音频合计最多个数（max_references）；缺省表示只有各自上限。 */
    maxReferences?: number;
    firstFrame?: boolean;
    lastFrame?: boolean;
    generateAudio?: boolean;
    hybrid?: boolean;
    /** 提示词最大字符数（new-api video_capabilities.max_input_chars）。 */
    maxInputChars?: number;
    /** 带首帧或尾帧时的提示词最大字符数（frame_max_input_chars）；缺省与 maxInputChars 相同。 */
    frameMaxInputChars?: number;
};

/** 与后端能力校验的提示词上限一致，超出的上游声明视为无效。 */
const MAX_PROMPT_CHARS = 1_000_000;

const UPSTREAM_OPERATIONS = ["text_to_video", "image_to_video", "reference_to_video", "audio_to_video"];

export function sanitizeFastaiCatalogVideoCapabilities(value: unknown): FastaiCatalogVideoCapabilities | undefined {
    const record = asRecord(value);
    const seconds = asRecord(record?.seconds);
    if (!record || !seconds) return undefined;
    const values = Array.from(new Set(numberArray(seconds.values).filter((item) => item > 0))).sort((a, b) => a - b);
    const min = count(seconds.min);
    const max = count(seconds.max);
    if (!values.length && !(min > 0 && max >= min)) return undefined;
    return {
        seconds: values.length ? { values } : { min, max },
        resolutions: stringArray(record.resolutions),
        ...(typeof record.defaultResolution === "string" && record.defaultResolution.trim() ? { defaultResolution: record.defaultResolution.trim() } : {}),
        ratios: stringArray(record.ratios),
        images: range(record.images),
        videos: range(record.videos),
        audios: range(record.audios),
        ...(count(record.maxReferences) > 0 ? { maxReferences: count(record.maxReferences) } : {}),
        firstFrame: record.firstFrame === true,
        lastFrame: record.lastFrame === true,
        ...(typeof record.generateAudio === "boolean" ? { generateAudio: record.generateAudio } : {}),
        ...(typeof record.hybrid === "boolean" ? { hybrid: record.hybrid } : {}),
        ...(count(record.maxInputChars) > 0 && count(record.maxInputChars) <= MAX_PROMPT_CHARS ? { maxInputChars: count(record.maxInputChars) } : {}),
        ...(count(record.frameMaxInputChars) > 0 && count(record.frameMaxInputChars) < count(record.maxInputChars) ? { frameMaxInputChars: count(record.frameMaxInputChars) } : {}),
    };
}

/** 把上游能力写进 video（原地修改），上游未声明的字段保留原值。 */
export function applyFastaiCatalogVideoCapabilities(video: VideoCapabilityConfig, caps: FastaiCatalogVideoCapabilities) {
    if (caps.seconds.values?.length) {
        const values = caps.seconds.values;
        video.duration = { selection: "enum", values, default: values.includes(video.duration.default) ? video.duration.default : values[0]! };
    } else {
        const min = caps.seconds.min!;
        const max = caps.seconds.max!;
        video.duration = { selection: "range", min, max, step: 1, default: Math.min(max, Math.max(min, video.duration.default || 5)) };
    }
    if (caps.ratios?.length) {
        video.ratios = [...caps.ratios];
        if (!video.ratios.includes(video.defaultRatio)) video.defaultRatio = video.ratios.includes("16:9") ? "16:9" : video.ratios[0]!;
    }
    if (caps.resolutions?.length) {
        video.resolutions = [...caps.resolutions];
        if (caps.defaultResolution && video.resolutions.includes(caps.defaultResolution)) video.defaultResolution = caps.defaultResolution;
        else if (!video.resolutions.includes(video.defaultResolution)) video.defaultResolution = video.resolutions[0]!;
    }
    const refs = video.references;
    if (caps.maxInputChars) {
        refs.promptMaxChars = caps.maxInputChars;
        refs.framePromptMaxChars = caps.frameMaxInputChars;
    } else if (!refs.promptMaxChars) refs.promptMaxChars = DEFAULT_VIDEO_PROMPT_MAX_CHARS;
    refs.maxImages = caps.images?.max ?? 0;
    refs.minImages = Math.min(caps.images?.min ?? 0, refs.maxImages);
    refs.maxVideos = caps.videos?.max ?? 0;
    refs.maxAudios = caps.audios?.max ?? 0;
    if (caps.maxReferences) refs.maxTotalReferences = caps.maxReferences;
    if ((refs.maxImages > 0 || caps.firstFrame) && !refs.maxImageBytes) refs.maxImageBytes = 30 * 1024 * 1024;
    if (refs.maxVideos > 0 && !refs.maxVideoBytes) refs.maxVideoBytes = 50 * 1024 * 1024;
    if (refs.maxAudios > 0 && !refs.maxAudioBytes) refs.maxAudioBytes = 15 * 1024 * 1024;
    if (caps.hybrid !== undefined) refs.framesExclusive = !caps.hybrid;

    const supported: Record<string, boolean> = {
        text_to_video: (caps.images?.min ?? 0) === 0,
        image_to_video: Boolean(caps.firstFrame),
        reference_to_video: refs.maxImages > 0 || refs.maxVideos > 0,
        audio_to_video: refs.maxAudios > 0,
    };
    const operations = UPSTREAM_OPERATIONS.filter((operation) => supported[operation]);
    for (const operation of video.operations) {
        if (!UPSTREAM_OPERATIONS.includes(operation) && !operations.includes(operation)) operations.push(operation);
    }
    video.operations = operations.length ? operations : ["text_to_video"];
    if (!video.operations.includes(video.defaultOperation)) video.defaultOperation = video.operations[0]!;
    if (caps.generateAudio !== undefined) video.generateAudio = { supported: caps.generateAudio, default: caps.generateAudio };
    return video;
}

function asRecord(value: unknown) {
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function count(value: unknown) {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function numberArray(value: unknown) {
    return Array.isArray(value) ? value.map(count) : [];
}

function stringArray(value: unknown) {
    return Array.isArray(value)
        ? Array.from(
              new Set(
                  value
                      .filter((item): item is string => typeof item === "string")
                      .map((item) => item.trim())
                      .filter(Boolean),
              ),
          )
        : [];
}

function range(value: unknown) {
    const record = asRecord(value);
    return { min: count(record?.min), max: count(record?.max) };
}

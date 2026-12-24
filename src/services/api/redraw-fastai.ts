// fastai: 转绘引擎接口（后端 internal/app/redraw_*_fastai.go，设计见 docs/content/docs/backend/fastai-redraw-plan.mdx）。
import type { DramaModelChoice } from "./drama";
import type { ManjuBatchModelCatalog } from "./manju-batch-fastai";
import type { RedrawFinish, RedrawImageVersion, RedrawNameSuggestion, RedrawOutfit, RedrawPolish, RedrawShotStudio } from "./redraw-studio-fastai";
import { apiBaseURL, http } from "./request";

export type RedrawMode = "precise" | "localized";
export type RedrawStatus = "draft" | "queued" | "running" | "paused" | "waiting_user" | "succeeded" | "failed" | "cancelled";
export type RedrawStepStatus = "pending" | "running" | "done" | "failed" | "skipped" | "stale" | "waiting_user";
export type RedrawSpeakerType = "character" | "voice" | "narrator" | "non_story" | "mixed";
export type RedrawAssetType = "character" | "scene" | "prop";

export type RedrawSettings = {
    /** 原片语言，默认 zh。 */
    language: string;
    /** 目标镜头时长；0 按模式默认（画风 10 秒、精准 15 秒）；最长 30，超过 15 需视频模型支持。 */
    segmentSeconds: number;
    /** 分析用文本模型，须能看视频；为空自动选。 */
    textModel?: DramaModelChoice;
    /** 费用上限（元），0 不限。 */
    budgetYuan: number;
    /** 画风转绘"改什么"；精准转绘不填。 */
    localization?: RedrawLocalization;
    /** 设定图模型；为空自动选。 */
    imageModel?: DramaModelChoice;
    /** 视频模型；为空优先 minimax-h3-xs。 */
    videoModel?: DramaModelChoice;
    /** 成片画幅，如 9:16；为空跟原片方向。 */
    aspectRatio?: string;
    /** 视频分辨率，默认 480p。 */
    videoResolution?: string;
    referenceAudio?: boolean;
    /** 出片明显偏慢且上游还在排队时，再提交一份同样的请求，先出来的用。 */
    hedgeSlowVideo?: boolean;
    /** 画风宫格版（精准管线）：不出设定图，宫格提示词用文字重塑外观，先模糊原宫格人脸。 */
    gridStyle?: boolean;
    /** 画风宫格版 A/B：照样出设定图锁长相。 */
    gridStyleDesigns?: boolean;
    /** 精准管线导出声音：original 原声、generated 视频生成的声音；空时精准用原声、画风宫格版用生成声。 */
    exportAudio?: "" | "original" | "generated";
    /** 语音合成模型（试读音）；为空取第一个可用的配音模型。 */
    ttsModel?: DramaModelChoice;
    /** 同一场景里后一个镜头从前一个镜头的最后一帧接着拍（画风转绘，会一个接一个出，更慢）。 */
    tailContinuity?: boolean;
    /** 全部镜头出完后自动检查并抹掉画面里的字幕。 */
    autoErase?: boolean;
    /** 全部镜头标记通过才导出成片。 */
    approvedOnly?: boolean;
    /** 不拼成片也不做字幕（批量转绘两个导出都没勾）。 */
    skipExport?: boolean;
};

export type RedrawDirection = "keep" | "partial" | "rewrite" | "people" | "culture";
export type RedrawStyle = { id?: string; name: string; description: string; negative?: string };
export type RedrawGlossaryEntry = { from: string; to: string; locked?: boolean };

export type RedrawLocalization = {
    direction: RedrawDirection;
    region: string;
    rename: boolean;
    glossary?: RedrawGlossaryEntry[];
    appearance: boolean;
    appearanceNote?: string;
    clothing: boolean;
    clothingNote?: string;
    scene: boolean;
    dialogueLanguage: string;
    linePolicy: "keep" | "localize" | "shorten";
    subtitleLanguage: string;
    notes?: string;
    style: RedrawStyle;
    review: "auto" | "check" | "skip";
};

export type RedrawCastCharacter = {
    id: string;
    name: string;
    tier: "main" | "supporting" | "extra" | string;
    role: string;
    personality?: string;
    relations?: string;
    appearance: string;
    outfit: string;
    sources: string[];
    keep_look?: boolean;
};
export type RedrawCastTable = { synopsis: string; characters: RedrawCastCharacter[] };

export type RedrawVoiceProfile = { gender: string; age_feel: string; pitch: string; timbre: string; pace: string; profile: string; sample_text: string; source_speaker?: string };
export type RedrawCostumeProfile = { name: string; human_shape: boolean; look: string; outfit: { front: string; back: string }; background: string; voice: RedrawVoiceProfile };

export type RedrawScriptLine = { no: string; speaker: string; text: string; start?: number; end?: number; over?: boolean };
export type RedrawScriptClip = {
    shot_id: string;
    scene: string;
    setting: string;
    characters: string[];
    outfits?: Record<string, string>;
    blocking: { start: string; end: string };
    timeline: { start: number; end: number; action: string }[];
    lines: RedrawScriptLine[];
};

export type RedrawBeat = {
    start: number;
    end: number;
    title: string;
    kind: string;
    characters: string[];
    scene: string;
    props?: string[];
    transition?: string;
    anchor: string;
    action: string;
    emotion: string;
    camera: string;
    sound?: string;
    voice: { line: string; delivery: string }[];
};
export type RedrawStoryboard = { setting: string; beats: RedrawBeat[]; self_review?: unknown[] };

export type RedrawVideoRef = { kind: string; key: string; name: string; resourceId: string; order: number; label: string };
export type RedrawLineCheck = {
    matches: { no: string; heard?: string; cer: number; start?: number; end?: number; speaker?: string; count: number }[];
    missing?: string[];
    repeated?: string[];
    typos?: string[];
    extra?: string[];
    wrongSpeaker?: string[];
    overrun?: boolean;
    silent?: boolean;
    pass: boolean;
    problems?: string[];
};
export type RedrawReviewIssue = { shot_ids: string[]; level: "major" | "minor" | string; kind: string; problem: string; reason?: string; suggestion: string; applied?: number; decision?: "accepted" | "kept" };

export type RedrawCreative = {
    /** 勾选着只跑的镜头 */
    focus?: string[];
    cast?: RedrawCastTable;
    issues?: RedrawReviewIssue[];
    castConfirmedAt?: string;
    export?: { durationMs: number; sourceDurationMs: number; width: number; height: number; offsetsMs: number[] };
    subtitles?: { language: string; srt: string; translatedLanguage?: string; translated?: string };
    erase?: Record<string, RedrawEraseJob>;
    polish?: RedrawPolish;
    nameSuggestions?: RedrawNameSuggestion[];
    /** 精准转绘沿用原片画风时，识别出的原片画风 */
    sourceStyle?: RedrawStyle;
    finish?: RedrawFinish;
};

export type RedrawAssetDesign = {
    costume?: RedrawCostumeProfile;
    prompt?: { prompt: string; negative: string };
    imageState?: "" | "done" | "failed";
    imageError?: string;
    threeView?: RedrawAttachment;
    roleVideo?: RedrawAttachment;
    voiceSample?: RedrawAttachment;
    history?: RedrawImageVersion[];
    outfits?: RedrawOutfit[];
};

export type RedrawAttachment = { taskId?: string; resourceId?: string; state: "running" | "done" | "failed"; error?: string };
export type RedrawAttachmentKind = "three_view" | "role_video" | "voice_sample";
export type RedrawEraseJob = { state: "queued" | "done" | "failed" | "restored"; force?: boolean; text?: string; originalResourceId?: string; erasedResourceId?: string; note?: string; error?: string };

export type RedrawLibraryItem = { id: string; kind: "style" | "prompt"; name: string; body: string; negative: string; coverResourceId: string; builtin: boolean };

export type RedrawStep = {
    name: string;
    title: string;
    scope: string;
    inputs: string[];
    manual?: boolean;
    status: RedrawStepStatus;
    detail?: string;
    done?: number;
    total?: number;
    attention?: number;
    error?: string;
    startedAt?: string;
    finishedAt?: string;
};

export type RedrawDraftLine = { start: number; end: number; speaker?: string; text: string; confidence: number; noSpeechProb: number };

export type RedrawShot = {
    id: string;
    idx: number;
    sourceIndex: number;
    sourceStartMs: number;
    sourceEndMs: number;
    forcedCut: boolean;
    clipResourceId: string;
    analysisState: "pending" | "submitted" | "done" | "edited" | "failed";
    analysisAttempts: number;
    analysisError: string;
    redoCount: number;
    keyframeResourceIds: string[];
    keyframeTimes: number[];
    draft: RedrawDraftLine[];
    analysis?: Record<string, unknown>;
    analysisNotes: string[];
    assetKeys: string[];
    script?: RedrawScriptClip;
    storyboard?: RedrawStoryboard;
    lineCheck?: RedrawLineCheck;
    videoRefs?: RedrawVideoRef[];
    videoPrompt?: string;
    contentSeconds: number;
    videoSeconds: number;
    videoState: "" | "checking" | "done" | "failed";
    videoResourceId: string;
    videoAttempts: number;
    videoError: string;
    videoNote: string;
    gridResourceId?: string;
    precise?: RedrawPreciseShot;
    studio?: RedrawShotStudio;
};

/** 转绘方式的显示名：画风宫格版走精准管线，名称要分开。 */
export const redrawModeLabel = (mode: RedrawMode, gridStyle?: boolean) => (mode !== "precise" ? "画风转绘" : gridStyle ? "画风宫格版" : "精准转绘");

// ---------- 精准转绘（P4） ----------

export type RedrawGridCell = { index: number; x: number; y: number; w: number; h: number; time: number };
export type RedrawGridSpec = { cols: number; rows: number; cellW: number; cellH: number; width: number; height: number; cells: RedrawGridCell[]; warnings?: string[] };
export type RedrawPreciseRef = { label: string; kind: string; key?: string; name: string; resourceId: string };
export type RedrawVisualBeat = {
    start: number;
    end: number;
    lens: { focal: string; aperture: string; size: string; angle: string; move: string; framing: string };
    picture: string;
    lines?: string[];
    foley: string;
};
export type RedrawVisualScript = {
    global: { camera: string; texture: string; light: string; audio: string };
    synopsis: string;
    blocking: string;
    beats: RedrawVisualBeat[];
    delivery: Record<string, string>;
    handoff: string;
};
export type RedrawPreciseShot = {
    grid?: RedrawGridSpec;
    gridPrompt?: { prompt: string; negative: string; warnings?: string[] };
    gridRefs?: RedrawPreciseRef[];
    gridLeftOut?: string[];
    newGridResourceId?: string;
    gridVersion: number;
    gridState?: "done" | "failed";
    gridError?: string;
    firstFrameResourceId?: string;
    layoutScore?: number;
    layoutWarning?: string;
    visual?: RedrawVisualScript;
    videoRefs?: RedrawPreciseRef[];
    videoLeftOut?: string[];
    lipOffset: number;
    lipNote?: string;
    cellRedo?: { cell: number; version: number; note?: string; error?: string };
    /** 最近一次「纠错重做」 */
    correction?: {
        state: "queued" | "diagnosed" | "done" | "failed";
        problems?: string[];
        note?: string;
        error?: string;
        at: string;
        result?: { diagnosis: { problem: string; cause: string }[]; beats?: { index: number }[]; delivery?: Record<string, string>; constraints?: string[]; redraw_grid?: boolean; grid_fix?: string };
    };
};

export type RedrawAsset = {
    id: string;
    key: string;
    type: RedrawAssetType;
    name: string;
    originalIdentity: string;
    description: string;
    storyRole: string;
    source: "analysis" | "manual" | "library";
    asrSpeaker: string;
    aliases: string[];
    looks: string[];
    shots: number[];
    lineCount: number;
    imagePrompt: string;
    imageResourceId: string;
    voiceRefResourceId?: string;
    design?: RedrawAssetDesign;
};

export type RedrawLine = {
    no: string;
    shot: number;
    start: number;
    end: number;
    speakerType: RedrawSpeakerType;
    characterId?: string;
    voiceName?: string;
    asrSpeaker?: string;
    delivery?: string;
    style?: string;
    text: string;
    textSource: string;
    asrText?: string;
    diff: "same" | "fixed" | "added" | "asr_only" | string;
    uncertain?: boolean;
    reasons?: string[];
    review?: string;
    dismissed?: boolean;
};

export type RedrawSpeakerVote = { asrSpeaker: string; speakerType: string; characterId?: string; voiceName?: string; share: number; seconds: number; disputed?: boolean };
export type RedrawLogEntry = { at: string; step?: string; level: "info" | "warn" | "error"; text: string };

export type RedrawProjectSummary = {
    id: string;
    mode: RedrawMode;
    pipeline: string;
    /** 画风宫格版；项目详情里看 settings.gridStyle。 */
    gridStyle?: boolean;
    title: string;
    seriesName: string;
    status: RedrawStatus;
    step: string;
    durationMs: number;
    error: string;
    createdAt: string;
    updatedAt: string;
    finishedAt?: string | null;
};

export type RedrawProject = RedrawProjectSummary & {
    sourceSha256: string;
    audioResourceId: string;
    width: number;
    height: number;
    asrSource: string;
    linesVersion: number;
    dialogueConfirmedAt?: string | null;
    storySummary: string;
    spentMicrocredits: number;
    budgetMicrocredits: number;
    attempts: number;
    settings: RedrawSettings;
    sourceResourceIds: string[];
    steps: RedrawStep[];
    /** 点过的按需动作（改写剧本、准备素材、成片加工等）的状态。 */
    actions?: RedrawStep[];
    shots: RedrawShot[];
    assets: RedrawAsset[];
    lines: RedrawLine[];
    speakerMap: RedrawSpeakerVote[];
    log: RedrawLogEntry[];
    resumed?: boolean;
    finalResourceId: string;
    creative?: RedrawCreative;
};

export type RedrawCall = {
    id: string;
    shotId: string;
    step: string;
    idempotencyKey: string;
    template: string;
    templateVersion: number;
    model: string;
    taskId: string;
    state: string;
    error: string;
    costMicrocredits: number;
    startedAt: string;
    finishedAt?: string | null;
    output?: string;
    validation?: string;
};

export type RedrawLineVersion = { id: string; version: number; reason: string; summary: string; createdBy: string; createdAt: string };
export type RedrawDedupeGroup = { type: RedrawAssetType; keepKey: string; keepName: string; memberKeys: string[]; names: string[]; confidence: number; evidence: string };
export type RedrawAssetInput = { type?: RedrawAssetType; name: string; aliases?: string[]; originalIdentity?: string; description?: string; storyRole?: string; looks?: string[] };

const base = (id: string) => `/redraw/projects/${encodeURIComponent(id)}`;

export function getRedrawAccess(signal?: AbortSignal) {
    return http.get<{ enabled: boolean }>("/redraw/access", { signal });
}

export function getRedrawModels(signal?: AbortSignal) {
    return http.get<ManjuBatchModelCatalog>("/redraw/models", { signal });
}

export function listRedrawProjects(page: number, pageSize: number, signal?: AbortSignal) {
    return http.get<{ items: RedrawProjectSummary[]; total: number }>("/redraw/projects", { params: { page, pageSize }, signal });
}

export function createRedrawProject(input: { mode: RedrawMode; title?: string; seriesName?: string; resourceIds: string[]; settings: RedrawSettings; start: boolean }) {
    return http.post<RedrawProject>("/redraw/projects", input);
}

export function getRedrawProject(id: string, signal?: AbortSignal) {
    return http.get<RedrawProject>(base(id), { signal });
}

export function deleteRedrawProject(id: string) {
    return http.delete<{ deleted: boolean }>(base(id));
}

/** 补导批量任务里跳过的成片和字幕。 */
export function exportSkippedRedrawProject(id: string) {
    return http.post<RedrawProject>(`${base(id)}/run`, { export: true });
}

export function runRedrawProject(id: string) {
    return http.post<RedrawProject>(`${base(id)}/run`, {});
}

export function pauseRedrawProject(id: string) {
    return http.post<RedrawProject>(`${base(id)}/pause`);
}

export function getRedrawCalls(id: string, signal?: AbortSignal) {
    return http.get<RedrawCall[]>(`${base(id)}/calls`, { signal });
}

export function getRedrawCall(id: string, callId: string, signal?: AbortSignal) {
    return http.get<RedrawCall>(`${base(id)}/calls/${encodeURIComponent(callId)}`, { signal });
}

export function getRedrawSRT(id: string, kind: "original" | "corrected" | "final" | "translated" | "source_final" | "bilingual") {
    return http.get<{ name: string; text: string }>(`${base(id)}/srt`, { params: { kind } });
}

export function saveRedrawLines(id: string, version: number, lines: RedrawLine[], autosave = false) {
    return http.put<RedrawProject>(`${base(id)}/lines`, { version, lines, autosave });
}

export function getRedrawLineVersions(id: string, signal?: AbortSignal) {
    return http.get<RedrawLineVersion[]>(`${base(id)}/lines/versions`, { signal });
}

export function getRedrawLineVersion(id: string, version: number, signal?: AbortSignal) {
    return http.get<RedrawLine[]>(`${base(id)}/lines/versions/${version}`, { signal });
}

export function restoreRedrawLines(id: string, version: number, current: number) {
    return http.post<RedrawProject>(`${base(id)}/lines/restore`, { version, current });
}

export function confirmRedrawDialogue(id: string, version: number) {
    return http.post<RedrawProject>(`${base(id)}/lines/confirm`, { version });
}

export function dismissRedrawLineDiff(id: string, no: string, version: number) {
    return http.post<RedrawProject>(`${base(id)}/lines/dismiss`, { no, version });
}

export function requestRedrawAction(id: string, action: "correct_typos" | "dedupe", charactersOnly = false) {
    return http.post<RedrawProject>(`${base(id)}/actions/${action}`, { charactersOnly });
}

export function createRedrawAsset(id: string, input: RedrawAssetInput) {
    return http.post<RedrawAsset>(`${base(id)}/assets`, input);
}

export function updateRedrawAsset(id: string, assetId: string, input: RedrawAssetInput) {
    return http.put<RedrawProject>(`${base(id)}/assets/${encodeURIComponent(assetId)}`, input);
}

export function deleteRedrawAsset(id: string, assetId: string) {
    return http.delete<RedrawProject>(`${base(id)}/assets/${encodeURIComponent(assetId)}`);
}

export function mergeRedrawAsset(id: string, assetId: string, intoId: string) {
    return http.post<RedrawProject>(`${base(id)}/assets/${encodeURIComponent(assetId)}/merge-into`, { intoId });
}

export function getRedrawDedupe(id: string, signal?: AbortSignal) {
    return http.get<RedrawDedupeGroup[]>(`${base(id)}/dedupe`, { signal });
}

export function applyRedrawDedupe(id: string, keepKeys: string[]) {
    return http.post<RedrawProject>(`${base(id)}/dedupe/apply`, { keepKeys });
}

export function saveRedrawShotAnalysis(id: string, shotId: string, analysis: string) {
    return http.put<RedrawProject>(`${base(id)}/shots/${encodeURIComponent(shotId)}/analysis`, { analysis });
}

export function retryRedrawAnalysis(id: string, input: { shotIds?: string[]; failedOnly?: boolean }) {
    return http.post<RedrawProject>(`${base(id)}/analysis/retry`, input);
}

export function saveRedrawCuts(id: string, cuts: number[]) {
    return http.put<RedrawProject>(`${base(id)}/cuts`, { cuts });
}

// ---------- 画风转绘（P2） ----------

export function updateRedrawSettings(id: string, settings: RedrawSettings) {
    return http.put<RedrawProject>(`${base(id)}/settings`, settings);
}

export function confirmRedrawCast(id: string) {
    return http.post<RedrawProject>(`${base(id)}/cast/confirm`);
}

export function saveRedrawCast(id: string, table: RedrawCastTable) {
    return http.put<RedrawProject>(`${base(id)}/cast`, table);
}

export function saveRedrawShotScript(id: string, shotId: string, clip: RedrawScriptClip) {
    return http.put<RedrawProject>(`${base(id)}/shots/${encodeURIComponent(shotId)}/script`, clip);
}

export function saveRedrawShotStoryboard(id: string, shotId: string, storyboard: RedrawStoryboard) {
    return http.put<RedrawProject>(`${base(id)}/shots/${encodeURIComponent(shotId)}/storyboard`, storyboard);
}

/** 用上传的视频替换一个镜头（照样复核，不自动重做）。 */
export function uploadRedrawShotVideo(id: string, shotId: string, resourceId: string) {
    return http.post<RedrawProject>(`${base(id)}/shots/${encodeURIComponent(shotId)}/video/upload`, { resourceId });
}

export function redoRedrawShotVideo(id: string, shotId: string, note: string) {
    return http.post<RedrawProject>(`${base(id)}/shots/${encodeURIComponent(shotId)}/video/redo`, { note });
}

export function saveRedrawCostume(id: string, assetId: string, profile: RedrawCostumeProfile) {
    return http.put<RedrawProject>(`${base(id)}/assets/${encodeURIComponent(assetId)}/costume`, profile);
}

export function regenerateRedrawAssetImage(id: string, assetId: string, prompt: string) {
    return http.post<RedrawProject>(`${base(id)}/assets/${encodeURIComponent(assetId)}/image/regenerate`, { prompt });
}

export function listRedrawLibrary(kind: "style" | "prompt", signal?: AbortSignal) {
    return http.get<RedrawLibraryItem[]>("/redraw/presets", { params: { kind }, signal });
}

export function createRedrawLibraryItem(input: { kind: "style" | "prompt"; name: string; body: string; negative?: string; coverResourceId?: string }) {
    return http.post<RedrawLibraryItem>("/redraw/presets", input);
}

export function deleteRedrawLibraryItem(itemId: string) {
    return http.delete<{ deleted: boolean }>(`/redraw/presets/${encodeURIComponent(itemId)}`);
}

/** 剧集素材库（P3）：同一部剧、同一画风下前几集定好的角色、场景、道具，后续集直接复用。 */
export type RedrawLibraryAsset = {
    id: string;
    scope: "series" | "user";
    seriesKey: string;
    seriesName: string;
    variant: string;
    variantLabel: string;
    type: RedrawAssetType;
    canonicalName: string;
    aliases: string[];
    originalIdentity: string;
    description: string;
    imageResourceId: string;
    voiceRefResourceId: string;
    cast?: RedrawCastCharacter;
    episodes: number;
    createdAt: string;
    updatedAt: string;
};

export type RedrawLibrarySeries = {
    seriesKey: string;
    seriesName: string;
    variant: string;
    variantLabel: string;
    assets: RedrawLibraryAsset[];
    updatedAt: string;
};

export function listRedrawSeriesLibrary(signal?: AbortSignal) {
    return http.get<RedrawLibrarySeries[]>("/redraw/library", { signal });
}

export function replaceRedrawLibraryImage(itemId: string, resourceId: string) {
    return http.post<RedrawLibraryAsset>(`/redraw/library/${encodeURIComponent(itemId)}/image`, { resourceId });
}

export function deleteRedrawLibraryAsset(itemId: string) {
    return http.delete<{ deleted: boolean }>(`/redraw/library/${encodeURIComponent(itemId)}`);
}

/** 整集声音检查（P3）：按角色汇总逐镜头台词复核。 */
export type RedrawVoiceCheckCharacter = {
    id: string;
    name: string;
    lines: number;
    shots: number[];
    unchecked: number;
    missing?: string[];
    wrongSpeaker?: string[];
    typos?: string[];
    flagged: boolean;
    reasons?: string[];
};
export type RedrawVoiceCheck = {
    shots: number;
    checkedShots: number;
    failedShots: number[];
    silentShots?: number[];
    overrunShots?: number[];
    characters: RedrawVoiceCheckCharacter[];
    flagged: number;
    voiceprintNote: string;
};

export function getRedrawVoiceCheck(id: string, signal?: AbortSignal) {
    return http.get<RedrawVoiceCheck>(`${base(id)}/voice-check`, { signal });
}

/** 后台「转绘任务」（§18.14）：全站没结束的转绘项目和卡住的模型调用。 */
export type RedrawAdminProject = {
    id: string;
    userId: string;
    mode: string;
    origin: string;
    title: string;
    seriesName: string;
    status: string;
    step: string;
    error: string;
    attempts: number;
    spentMicrocredits: number;
    leased: boolean;
    leaseUntil?: string;
    updatedAt: string;
};
export type RedrawAdminCall = { id: string; projectId: string; userId: string; step: string; key: string; model: string; taskId: string; state: string; startedAt: string };
export type RedrawAdminTasks = { projects: RedrawAdminProject[]; stuckCalls: RedrawAdminCall[]; stuckAfterMinutes: number };
export type RedrawAdminAction = "pause" | "cancel" | "release" | "resume";

export function getRedrawAdminTasks(signal?: AbortSignal) {
    return http.get<RedrawAdminTasks>("/admin/fastai/redraw-tasks", { signal });
}

export function runRedrawAdminAction(id: string, action: RedrawAdminAction) {
    return http.post<{ ok: boolean }>(`/admin/fastai/redraw-tasks/${encodeURIComponent(id)}/${action}`);
}

export function failRedrawAdminCall(id: string) {
    return http.post<{ ok: boolean }>(`/admin/fastai/redraw-calls/${encodeURIComponent(id)}/fail`);
}

/** 镜头问题反馈与诊断包（§18.10）。 */
export type RedrawFeedbackShot = { shotId: string; problems: string[]; note: string; withClip: boolean };
export type RedrawFeedback = { id: string; userId: string; projectId: string; title: string; createdAt: string; shots: RedrawFeedbackShot[] };

export function listRedrawFeedbackProblems(signal?: AbortSignal) {
    return http.get<string[]>("/redraw/feedback-problems", { signal });
}

export function submitRedrawFeedback(id: string, shots: RedrawFeedbackShot[]) {
    return http.post<RedrawFeedback>(`${base(id)}/feedback`, { shots });
}

export function listRedrawFeedback(signal?: AbortSignal) {
    return http.get<RedrawFeedback[]>("/admin/fastai/redraw-feedback", { signal });
}

/** 诊断包下载地址（管理员，Cookie 登录态，边打包边下载）。 */
export function redrawDiagnosticsUrl(feedbackId: string) {
    return `${String(apiBaseURL).replace(/\/+$/, "")}/admin/fastai/redraw-feedback/${encodeURIComponent(feedbackId)}/download`;
}

/** 用户级角色库（§18.8）：跨剧复用；删除、换图沿用素材库接口。 */
export type RedrawRoleTags = { gender?: string; age?: string; region?: string; era?: string; style?: string; features?: string[] };
export type RedrawRoleMatch = { assetId: string; name: string; reason: string; warning?: string };
export type RedrawRole = RedrawLibraryAsset & {
    tags?: RedrawRoleTags;
    source: string;
    describeState?: "running" | "done" | "failed";
    describeError?: string;
    matches?: RedrawRoleMatch[];
};

export function listRedrawRoles(projectId?: string, signal?: AbortSignal) {
    return http.get<RedrawRole[]>("/redraw/roles", { params: projectId ? { projectId } : undefined, signal });
}

export function importRedrawRole(resourceId: string, name: string) {
    return http.post<RedrawRole>("/redraw/roles/import", { resourceId, name });
}

export function saveRedrawRoleFromSeries(libraryId: string) {
    return http.post<RedrawRole>(`/redraw/roles/from-series/${encodeURIComponent(libraryId)}`);
}

export function describeRedrawRole(roleId: string) {
    return http.post<RedrawRole>(`/redraw/roles/${encodeURIComponent(roleId)}/describe`);
}

export function updateRedrawRole(roleId: string, body: { name: string; aliases: string[]; description: string }) {
    return http.patch<RedrawRole>(`/redraw/roles/${encodeURIComponent(roleId)}`, body);
}

export function applyRedrawRole(projectId: string, assetId: string, roleId: string) {
    return http.post<RedrawProject>(`${base(projectId)}/assets/${encodeURIComponent(assetId)}/apply-role`, { roleId });
}

/** 重新识别：识别失败或换了识别渠道后从识别重来（视频分析会重新扣费）。 */
export function rerunRedrawASR(id: string) {
    return http.post<RedrawProject>(`${base(id)}/asr/rerun`);
}

// ---------- AI 助手（§18.9） ----------

export type RedrawAssistantAction = { type: "goto_tab"; tab: string } | { type: "highlight_shot"; shot: number } | { type: "select_shots"; shots: number[] } | { type: "open_asset"; name: string };

export interface RedrawAssistantReceipt {
    index: number;
    ok: boolean;
    note?: string;
}

export interface RedrawAssistantMessage {
    id: string;
    role: "user" | "assistant";
    content: string;
    actions: RedrawAssistantAction[];
    receipt?: RedrawAssistantReceipt[];
    state: "running" | "done" | "failed";
    createdAt: string;
    cards?: RedrawAssistantCard[];
    round?: number;
    skill?: string;
}

export interface RedrawAssistantCard {
    tool: string;
    title: string;
    args: Record<string, unknown>;
    summary: string;
    scope: string;
    paid: boolean;
    irreversible: boolean;
    state: "pending" | "running" | "done" | "failed" | "rejected";
    result?: string;
}

export interface RedrawAssistantSkill {
    key: string;
    name: string;
    description: string;
    steps: string;
    builtin: boolean;
    enabled: boolean;
}

export function listRedrawAssistant(id: string, signal?: AbortSignal) {
    return http.get<RedrawAssistantMessage[]>(`${base(id)}/assistant`, { signal });
}

export function askRedrawAssistant(id: string, question: string, skill = "") {
    return http.post<RedrawAssistantMessage[]>(`${base(id)}/assistant`, { question, skill });
}

/** 确认或取消助手的一张确认卡片；确认后由后端执行，每张卡片只执行一次。 */
export function confirmRedrawAssistantCard(id: string, messageId: string, index: number, confirm: boolean) {
    return http.post<RedrawAssistantMessage>(`${base(id)}/assistant/${encodeURIComponent(messageId)}/cards/${index}`, { confirm });
}

export function listRedrawAssistantSkills(all = false) {
    return http.get<RedrawAssistantSkill[]>(`/redraw/assistant/skills`, { params: all ? { all: "1" } : undefined });
}

export function saveRedrawAssistantSkill(body: { key: string; name: string; description: string; steps: string; enabled: boolean; sort?: number }) {
    return http.put<RedrawAssistantSkill[]>(`/redraw/assistant/skills`, body);
}

export function deleteRedrawAssistantSkill(key: string) {
    return http.delete<RedrawAssistantSkill[]>(`/redraw/assistant/skills/${encodeURIComponent(key)}`);
}

export function receiptRedrawAssistant(id: string, messageId: string, receipt: RedrawAssistantReceipt[]) {
    return http.post<RedrawAssistantMessage>(`${base(id)}/assistant/${encodeURIComponent(messageId)}/receipt`, { receipt });
}

export function clearRedrawAssistant(id: string) {
    return http.delete<unknown>(`${base(id)}/assistant`);
}

/** 重做新宫格：prompt 非空时按改后的提示词出图，rewrite 为 true 时让模型重写提示词。 */
export function redoRedrawShotGrid(id: string, shotId: string, body: { prompt?: string; rewrite?: boolean }) {
    return http.post<RedrawProject>(`${base(id)}/shots/${encodeURIComponent(shotId)}/grid/redo`, body);
}

/** 用上传的图片替换新宫格的一格；version 是当前新宫格版本。 */
export function replaceRedrawGridCell(id: string, shotId: string, body: { cell: number; version: number; resourceId?: string; mode?: "ai"; note?: string }) {
    return http.post<RedrawProject>(`${base(id)}/shots/${encodeURIComponent(shotId)}/grid-cell`, body);
}

export type RedrawVoiceResult = { project: RedrawProject; done: string[]; missing: string[] };

/** 从原片截取角色声音参考；assetId 为空时给所有缺声音参考的角色补齐。 */
export function extractRedrawVoiceRefs(id: string, assetId = "") {
    return http.post<RedrawVoiceResult>(`${base(id)}/voices/extract`, { assetId });
}

/** 上传的音频做声音参考；resourceId 为空时删除。 */
export function setRedrawVoiceRef(id: string, assetId: string, resourceId: string) {
    return http.put<RedrawProject>(`${base(id)}/assets/${encodeURIComponent(assetId)}/voice`, { resourceId });
}

/** 给有设定图的角色出一张三视图（正面、侧面、背面）。 */
export function generateRedrawThreeView(id: string, assetId: string) {
    return http.post<RedrawProject>(`${base(id)}/assets/${encodeURIComponent(assetId)}/three-view`);
}

/** 给资产出附件：三视图、角色视频（设定图首帧转身一周）、试读音（按声音档案合成）。 */
export function generateRedrawAttachment(id: string, assetId: string, kind: RedrawAttachmentKind) {
    return http.post<RedrawProject>(`${base(id)}/assets/${encodeURIComponent(assetId)}/attachments/${kind}`, {});
}

/** 去成片字幕：shotIds 为空时处理全部有视频的镜头；force 时没检测到字幕也擦底部字幕带。 */
export function eraseRedrawSubtitles(id: string, body: { shotIds?: string[]; force?: boolean }) {
    return http.post<RedrawProject>(`${base(id)}/erase-subtitles`, body);
}

/** 换回去字幕前的原视频。 */
export function restoreRedrawShotVideo(id: string, shotId: string) {
    return http.post<RedrawProject>(`${base(id)}/shots/${encodeURIComponent(shotId)}/restore-video`, {});
}

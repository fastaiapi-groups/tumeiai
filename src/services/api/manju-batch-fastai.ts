// fastai: 批量转绘队列接口（后端 internal/app/manju_batch_fastai.go）。
import type { DramaCapability, DramaModelChoice, DramaModelOption } from "./drama";
import { http } from "./request";

export type ManjuBatchScriptReview = "auto" | "check" | "skip";
export type ManjuBatchPlotMode = "keep" | "adapt";
export type ManjuBatchDialogueMode = "keep" | "localize" | "shorten";

export type ManjuBatchSettings = {
    seriesName: string;
    styleId: string;
    styleName: string;
    stylePrompt: string;
    region: string;
    language: string;
    aspectRatio: "9:16" | "16:9" | "1:1";
    segmentSeconds: number;
    costCapYuan: number;
    scriptReview: ManjuBatchScriptReview;
    plotMode: ManjuBatchPlotMode;
    dialogueMode: ManjuBatchDialogueMode;
    exportMp4: boolean;
    exportJianying: boolean;
    /** 为空时后端按默认补上（文本 gemini-3.8-flash、图片 gpt-image-2.6-flare、视频 minimax-h3-xs）。 */
    textModel?: DramaModelChoice;
    imageModel?: DramaModelChoice;
    videoModel?: DramaModelChoice;
};

/** 文本只列能看视频的，视频只列能尾帧续接的；画幅由页面按成片比例再筛。 */
export type ManjuBatchModelCatalog = {
    options: Partial<Record<DramaCapability, DramaModelOption[]>>;
    defaults: Partial<Record<DramaCapability, DramaModelChoice>>;
};

export type ManjuBatchStageState = "todo" | "running" | "done" | "failed" | "skipped";
export type ManjuBatchStatus = "queued" | "running" | "paused" | "succeeded" | "failed";

export type ManjuBatchStage = { key: string; label: string; state: ManjuBatchStageState; detail?: string; elapsedMs?: number };

export type ManjuBatchItem = {
    id: string;
    batchId: string;
    position: number;
    seriesName: string;
    episodeNo: number;
    title: string;
    sourceResourceId: string;
    sourceName: string;
    sourceDurationMs: number;
    /** 未完成任务的原片字节数，用来认"续跑"。 */
    sourceBytes?: number;
    /** 停在费用上限上，要调高上限才能继续。 */
    overBudget?: boolean;
    status: ManjuBatchStatus;
    stage: string;
    dramaProjectId: string;
    /** 转绘引擎的项目（与任务同号）；为空且 dramaProjectId 不为空的是旧引擎任务。 */
    redrawProjectId: string;
    /** redraw 转绘引擎，legacy 漫剧引擎的旧任务；还没开始时为空。 */
    engine?: "redraw" | "legacy";
    finalResourceId: string;
    jianyingReady: boolean;
    spentMicrocredits: number;
    error: string;
    attempts: number;
    createdAt: string;
    updatedAt: string;
    finishedAt?: string | null;
    settings: ManjuBatchSettings;
    stages: ManjuBatchStage[];
    progress: number;
    segments: number;
    /** 全部步骤的执行时间（毫秒），同时进行的只算一次；timing 表示还在计时。旧引擎任务没有。 */
    elapsedMs?: number;
    timing?: boolean;
};

export type ManjuBatchCounts = { total: number; running: number; queued: number; paused: number; succeeded: number; failed: number };
export type ManjuBatchQueue = { items: ManjuBatchItem[]; counts: ManjuBatchCounts };

export type ManjuBatchArchiveItem = {
    id: string;
    title: string;
    dramaProjectId: string;
    redrawProjectId?: string;
    episodeId?: string;
    finalResourceId?: string;
    jianyingReady: boolean;
    finishedAt?: string;
};

export function getManjuBatchModels(signal?: AbortSignal) {
    return http.get<ManjuBatchModelCatalog>("/manju-batch/models", { signal });
}

export function getManjuBatchQueue(signal?: AbortSignal) {
    return http.get<ManjuBatchQueue>("/manju-batch/items", { signal });
}

export function createManjuBatch(input: { resourceIds: string[]; names: Record<string, string>; settings: ManjuBatchSettings }) {
    return http.post<ManjuBatchQueue>("/manju-batch/items", input);
}

export function pauseManjuBatch() {
    return http.post<ManjuBatchQueue>("/manju-batch/pause");
}

export function resumeManjuBatch() {
    return http.post<ManjuBatchQueue>("/manju-batch/resume");
}

export function retryFailedManjuBatch() {
    return http.post<ManjuBatchQueue>("/manju-batch/retry-failed");
}

export function unlockManjuBatch() {
    return http.post<ManjuBatchQueue>("/manju-batch/unlock");
}

export function retryManjuBatchItem(id: string) {
    return http.post<ManjuBatchQueue>(`/manju-batch/items/${encodeURIComponent(id)}/retry`);
}

/** 调高这个任务的费用上限并接着跑。 */
export function raiseManjuBatchCostCap(id: string, costCapYuan: number) {
    return http.post<ManjuBatchQueue>(`/manju-batch/items/${encodeURIComponent(id)}/cost-cap`, { costCapYuan });
}

/** 旧引擎上失败的任务改用转绘引擎从头重跑（已花费用不退、不复用）。 */
export function retryManjuBatchItemOnRedraw(id: string) {
    return http.post<ManjuBatchQueue>(`/manju-batch/items/${encodeURIComponent(id)}/retry-redraw`);
}

export function removeManjuBatchItem(id: string) {
    return http.delete<ManjuBatchQueue>(`/manju-batch/items/${encodeURIComponent(id)}`);
}

export function deleteManjuBatchProject(id: string) {
    return http.delete<ManjuBatchQueue>(`/manju-batch/items/${encodeURIComponent(id)}/project`);
}

export function getManjuBatchArchive(signal?: AbortSignal) {
    return http.get<ManjuBatchArchiveItem[]>("/manju-batch/archive", { signal });
}

/** 后台「批量转绘」设置：单账号同时运行的视频数上限，附平台运行策略里会卡住并发的几个上限。 */
export type ManjuBatchAdminSettings = {
    setting: ManjuBatchAdminSetting & { updatedBy?: string; updatedAt?: string };
    platform: { activeTaskLimit: number; workerConcurrency: number; channelConcurrency: number };
    /** 还没到终态的旧引擎（漫剧引擎）任务数。 */
    legacyRemaining: number;
};

export function getManjuBatchAdminSettings(signal?: AbortSignal) {
    return http.get<ManjuBatchAdminSettings>("/admin/fastai/manju-batch-settings", { signal });
}

/** redrawScope：转绘引擎开放范围，admin 只给管理员、whitelist 加白名单（用户 ID 或邮箱）、all 全部用户。 */
export type ManjuBatchAdminSetting = { maxConcurrentPerUser: number; redrawScope: "admin" | "whitelist" | "all"; redrawWhitelist: string[] };

export function updateManjuBatchAdminSettings(setting: ManjuBatchAdminSetting) {
    return http.put<ManjuBatchAdminSettings>("/admin/fastai/manju-batch-settings", setting);
}

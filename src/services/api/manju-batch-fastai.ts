// fastai: 批量转绘队列接口（后端 internal/app/manju_batch_fastai.go）。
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
};

export type ManjuBatchStageState = "todo" | "running" | "done" | "failed" | "skipped";
export type ManjuBatchStatus = "queued" | "running" | "paused" | "succeeded" | "failed";

export type ManjuBatchStage = { key: string; label: string; state: ManjuBatchStageState; detail?: string };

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
    status: ManjuBatchStatus;
    stage: string;
    dramaProjectId: string;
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
};

export type ManjuBatchCounts = { total: number; running: number; queued: number; paused: number; succeeded: number; failed: number };
export type ManjuBatchQueue = { items: ManjuBatchItem[]; counts: ManjuBatchCounts };

export type ManjuBatchArchiveItem = {
    id: string;
    title: string;
    dramaProjectId: string;
    episodeId?: string;
    finalResourceId?: string;
    jianyingReady: boolean;
    finishedAt?: string;
};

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

export function removeManjuBatchItem(id: string) {
    return http.delete<ManjuBatchQueue>(`/manju-batch/items/${encodeURIComponent(id)}`);
}

export function deleteManjuBatchProject(id: string) {
    return http.delete<ManjuBatchQueue>(`/manju-batch/items/${encodeURIComponent(id)}/project`);
}

export function getManjuBatchArchive(signal?: AbortSignal) {
    return http.get<ManjuBatchArchiveItem[]>("/manju-batch/archive", { signal });
}

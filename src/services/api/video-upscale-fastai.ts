// fastai: 视频高清放大接口（后端 internal/app/video_upscale_fastai.go）。
import { http } from "./request";

export type VideoUpscaleTier = {
    resolution: "720p" | "1080p" | "2k" | "4k";
    label: string;
    shortEdge: number;
    /** 当前账号实扣，微积分 / 源视频秒。 */
    unitPriceMicrocredits: number;
    available: boolean;
};

export type VideoUpscaleOptions = {
    available: boolean;
    reason?: string;
    label?: string;
    scales: number[];
    defaultScale: number;
    minSeconds: number;
    maxSeconds: number;
    maxSourceShortEdge: number;
    maxFps: number;
    maxBytes: number;
    tiers: VideoUpscaleTier[];
};

export type VideoUpscalePlan = {
    sourceResourceId: string;
    sourceName: string;
    sourceWidth: number;
    sourceHeight: number;
    sourceDurationMs: number;
    scale: number;
    outputWidth: number;
    outputHeight: number;
    resolution: string;
    billableSeconds: number;
    unitPriceMicrocredits: number;
    estimateMicrocredits: number;
};

export type VideoUpscaleTask = {
    id: string;
    status: "queued" | "running" | "succeeded" | "failed" | "cancelled" | string;
    stage: string;
    progress: number;
    error?: string;
    createdAt: string;
    completedAt?: string;
    plan: VideoUpscalePlan;
    resultResourceId?: string;
    resultUrl?: string;
    resultWidth?: number;
    resultHeight?: number;
    resultBytes?: number;
    chargedMicrocredits?: number;
};

export function getVideoUpscaleOptions() {
    return http.get<VideoUpscaleOptions>("/upscale/options");
}

export function listVideoUpscaleTasks() {
    return http.get<VideoUpscaleTask[]>("/upscale/tasks");
}

export function createVideoUpscaleTask(input: { resourceId: string; scale: number; sourceName?: string; idempotencyKey?: string }) {
    return http.post<VideoUpscaleTask>("/upscale/tasks", input);
}

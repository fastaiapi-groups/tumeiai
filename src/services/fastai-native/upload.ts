// fastai: native —— 链路 A：客户端本机模式下，导入的图片 / 视频 / 音频原件只存本机。
//
// 由 uploadResourceFile 首行一行挂接调用。返回 null 表示不接管（浏览器、云端模式、空间工作区、
// 壳不支持、本地写入失败），调用方照常走上游上传。返回值与上游上传完全相同的 RemoteResource。

import { getActiveUserScope } from "@/lib/user-scope";
import { http } from "@/services/api/request";
import type { RemoteResource, ResourceUploadMeta } from "@/services/api/resources";

import { fastaiRuntime } from "./runtime";

const THUMBNAIL_EDGE = 512;

function personalScope() {
    const scope = getActiveUserScope();
    return scope && !scope.includes(":team:") ? scope : "";
}

async function encodeThumbnail(source: CanvasImageSource, width: number, height: number): Promise<Blob | null> {
    if (!width || !height) return null;
    const scale = Math.min(1, THUMBNAIL_EDGE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.82));
}

async function imagePreview(file: Blob) {
    const bitmap = await createImageBitmap(file);
    try {
        return { width: bitmap.width, height: bitmap.height, durationMs: 0, thumbnail: await encodeThumbnail(bitmap, bitmap.width, bitmap.height) };
    } finally {
        bitmap.close();
    }
}

async function mediaPreview(file: Blob, kind: "video" | "audio") {
    const url = URL.createObjectURL(file);
    const element = document.createElement(kind);
    element.preload = "metadata";
    element.muted = true;
    try {
        await new Promise<void>((resolve, reject) => {
            const timer = window.setTimeout(() => reject(new Error("读取媒体信息超时")), 15000);
            element.onloadedmetadata = () => {
                window.clearTimeout(timer);
                resolve();
            };
            element.onerror = () => {
                window.clearTimeout(timer);
                reject(new Error("无法读取媒体信息"));
            };
            element.src = url;
        });
        const durationMs = Number.isFinite(element.duration) ? Math.round(element.duration * 1000) : 0;
        if (!(element instanceof HTMLVideoElement)) return { width: 0, height: 0, durationMs, thumbnail: null };
        const video = element;
        await new Promise<void>((resolve) => {
            const done = () => resolve();
            video.onseeked = done;
            window.setTimeout(done, 5000);
            video.currentTime = Math.min(0.5, Math.max(0, (video.duration || 1) / 10));
        });
        return { width: video.videoWidth, height: video.videoHeight, durationMs, thumbnail: await encodeThumbnail(video, video.videoWidth, video.videoHeight) };
    } finally {
        element.removeAttribute("src");
        element.load();
        URL.revokeObjectURL(url);
    }
}

async function preview(file: Blob, kind: "image" | "video" | "audio") {
    try {
        return kind === "image" ? await imagePreview(file) : await mediaPreview(file, kind);
    } catch {
        // 解码失败不阻止导入：没有缩略图时浏览器端显示缺失占位，本机照常显示原件。
        return { width: 0, height: 0, durationMs: 0, thumbnail: null };
    }
}

/** 把文件交给壳：放进隐藏的文件输入框，壳的 preload 从 DOM 取出（取得真实路径时不读入内存）。 */
async function prepareImport(media: NonNullable<NonNullable<typeof fastaiRuntime.native>["media"]>, file: Blob, mimeType: string, kind: string) {
    const input = document.createElement("input");
    input.type = "file";
    input.hidden = true;
    input.id = `fastai-import-${crypto.randomUUID()}`;
    const transfer = new DataTransfer();
    transfer.items.add(file instanceof File ? file : new File([file], kind, { type: mimeType }));
    input.files = transfer.files;
    document.body.appendChild(input);
    try {
        return await media.prepareImport(input.id);
    } finally {
        input.remove();
    }
}

export async function fastaiNativeUpload(file: Blob, kind: "image" | "video" | "audio" | "file", meta?: ResourceUploadMeta, onProgress?: (uploadedBytes: number, totalBytes: number) => void): Promise<RemoteResource | null> {
    const native = fastaiRuntime.native;
    if (!native?.storage || !native.media || !fastaiRuntime.can("deviceStorage")) return null;
    if (kind === "file" || !personalScope()) return null;
    let config;
    try {
        config = await native.storage.getConfig();
    } catch {
        return null;
    }
    if (config.mode !== "device") return null;
    const mimeType = file.type || (kind === "image" ? "image/png" : kind === "video" ? "video/mp4" : "audio/mpeg");
    if (!mimeType.startsWith(`${kind}/`)) return null;

    let ticket;
    try {
        ticket = await prepareImport(native.media, file, mimeType, kind);
    } catch {
        // 本机目录不可写、磁盘满等：回落云端上传，不新增报错路径。
        return null;
    }
    try {
        const info = await preview(file, kind);
        const form = new FormData();
        form.append("kind", kind);
        form.append("fileName", meta?.fileName || (file instanceof File ? file.name : `${kind}`));
        form.append("mimeType", mimeType);
        form.append("size", String(ticket.size));
        form.append("sha256", ticket.sha256);
        form.append("width", String(Math.round(meta?.width || info.width || 0)));
        form.append("height", String(Math.round(meta?.height || info.height || 0)));
        form.append("durationMs", String(Math.round(meta?.durationMs || info.durationMs || 0)));
        if (info.thumbnail) form.append("thumbnail", info.thumbnail, "thumbnail.jpg");
        const headers: Record<string, string> = { "X-Fastai-Device": native.deviceId };
        if (meta?.idempotencyKey?.trim()) headers["X-Idempotency-Key"] = meta.idempotencyKey.trim();
        if (meta?.expectedUserId) headers["X-Canvas-Expected-User"] = meta.expectedUserId;
        const data = await http.post<{ resource: RemoteResource }>("/fastai/device/resources", form, { headers, signal: meta?.signal });
        await native.media.commitImport(ticket.token, data.resource.id, data.resource.mimeType || mimeType);
        onProgress?.(ticket.size, ticket.size);
        return data.resource;
    } catch (error) {
        await native.media.abortImport(ticket.token).catch(() => undefined);
        if (meta?.signal?.aborted) throw error;
        // 服务端未登记（旧后端、设备被移除）时回落云端上传；其他错误同样回落，保证导入不失败。
        return null;
    }
}

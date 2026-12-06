/**
 * fastai: 视频复刻（drama 子服务：短剧解析、生成视频、导入漫剧、重绘；代码在 turing-media 仓库 drama-service/）的接口。
 * 注意和「短剧制作」（Go 后端 /api/dramas，services/api/drama.ts）不是一回事。
 *
 * drama 的接口在 /api/drama/v1 下，和 drama 原网页一一对应：GET 返回页面数据（字段与原模板一致，多一个 view），
 * 表单提交返回 { redirect, msg }（原网页提交后要回到的地址和提示）。同域，经 nginx 转发到 drama 容器。
 */
import { http } from "./request";

export const REMAKE_PREFIX = "/drama/v1";

export type RemakeRedirect = { redirect: string; msg: string };
export type RemakeFormValue = string | number | boolean | Blob | null | undefined | Array<string | number>;
// drama 页面数据字段多且随页面变化，页面里按需取用。
export type RemakeData = Record<string, any>;

export function remakeGet<T = RemakeData>(path: string, params?: Record<string, string | number | undefined | null>, signal?: AbortSignal) {
    const query = params ? Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")) : undefined;
    return http.get<T>(REMAKE_PREFIX + path, { params: query, signal });
}

export function remakePost<T = RemakeRedirect>(path: string, data: Record<string, RemakeFormValue> = {}, options?: { signal?: AbortSignal; timeout?: number; onUploadProgress?: (loaded: number, total: number) => void }) {
    const hasFile = Object.values(data).some((v) => v instanceof Blob);
    let body: FormData | URLSearchParams;
    if (hasFile) {
        const form = new FormData();
        for (const [k, v] of Object.entries(data)) append(form, k, v);
        body = form;
    } else {
        const params = new URLSearchParams();
        for (const [k, v] of Object.entries(data)) {
            if (v === undefined || v === null) continue;
            if (Array.isArray(v)) v.forEach((x) => params.append(k, String(x)));
            else params.append(k, String(v));
        }
        body = params;
    }
    return http.post<T>(REMAKE_PREFIX + path, body, {
        signal: options?.signal,
        timeout: hasFile ? 0 : options?.timeout,
        onUploadProgress: options?.onUploadProgress ? ({ loaded, total }) => options.onUploadProgress?.(loaded, total ?? 0) : undefined,
    });
}

/** 多个文件放同名字段（例如新建作品的 videos）。 */
export function remakeUpload<T = RemakeRedirect>(path: string, files: { field: string; file: File }[], fields: Record<string, RemakeFormValue>, onUploadProgress?: (loaded: number, total: number) => void) {
    const form = new FormData();
    for (const { field, file } of files) form.append(field, file, file.name);
    for (const [k, v] of Object.entries(fields)) append(form, k, v);
    return http.post<T>(REMAKE_PREFIX + path, form, { timeout: 0, onUploadProgress: onUploadProgress ? ({ loaded, total }) => onUploadProgress(loaded, total ?? 0) : undefined });
}

function append(form: FormData, key: string, v: RemakeFormValue) {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((x) => form.append(key, String(x)));
    else if (v instanceof Blob) form.append(key, v, (v as File).name || key);
    else form.append(key, String(v));
}

/** 「/p/<作品ID>/…」→ 作品 ID。 */
export function remakeProjectIdFrom(redirect?: string) {
    const m = /\/p\/([^/?#]+)/.exec(redirect ?? "");
    return m ? decodeURIComponent(m[1]) : null;
}

/** drama 原网页地址 → 本站「视频复刻」下的地址（提交后跳转用）。 */
export function remakeRoute(redirect?: string) {
    if (!redirect) return "/remake";
    const url = new URL(redirect, window.location.origin);
    const p = /^\/p\/([^/]+)(.*)$/.exec(url.pathname);
    if (p) {
        const [, pid, rest] = p;
        const tab = url.searchParams.get("tab");
        if (!rest || rest === "/") return `/remake/${pid}${tab ? `?tab=${tab}` : ""}`;
        if (rest === "/style-transfer") return `/remake/${pid}/repaint`;
        const unit = /^\/u\/(\d+)(\/review|\/runs)?$/.exec(rest);
        if (unit) return `/remake/${pid}/units/${unit[1]}${unit[2] ?? ""}`;
        return `/remake/${pid}${rest}${url.search}`;
    }
    if (url.pathname === "/" || url.pathname === "") return "/remake";
    if (url.pathname === "/style-transfer") return "/remake/repaint";
    return `/remake${url.pathname}${url.search}`;
}

export type RemakeMeta = {
    job_kinds: Record<string, string>;
    job_status: Record<string, string>;
    input_modes: Record<string, string>;
    enum_labels: Record<string, Record<string, string>>;
    low_confidence: number;
    tabs: Record<string, string>;
};

export type RemakeModels = {
    route: "direct" | "platform";
    analysis: Array<{ model: string; video: boolean; input_usd_per_m: number | null; output_usd_per_m: number | null; unit_usd_per_min: number | null }>;
    default_model: string;
    transcribe_model: string;
    produce: { route: "direct" | "platform"; model: string; channel_id: string; resolution: string };
};

export type RemakeJob = {
    id: string;
    kind: string;
    kind_label?: string;
    summary?: string;
    project_id: string | null;
    params: Record<string, unknown> & { episode?: number; episodes?: number[]; model?: string };
    status: string;
    progress: number;
    message: string;
    error?: string | null;
    result?: Record<string, unknown> | null;
    created_at: string;
    cancel_requested?: boolean;
    owner?: string | null;
};

export const remakeMeta = (signal?: AbortSignal) => remakeGet<RemakeMeta>("/meta", undefined, signal);
export const remakeModels = (signal?: AbortSignal) => remakeGet<RemakeModels>("/models", undefined, signal);
export const cancelRemakeJob = (id: string) => remakePost(`/jobs/${encodeURIComponent(id)}/cancel`);

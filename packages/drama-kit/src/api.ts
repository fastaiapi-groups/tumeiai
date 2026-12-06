/**
 * drama 服务（短剧解析、生成视频、导入漫剧、重绘）的接口客户端。只用 fetch：浏览器和 Electron/Node 主进程都能用。
 *
 * 接口在 `/api/drama/v1` 下，返回 `{ code, data, msg, reason }`（code 不为 0 即失败）。表单提交类接口成功时
 * data 是 `{ redirect, msg }`（原网页提交后要跳去的地址），例如新建重绘返回 `/p/<作品ID>/style-transfer`。
 *
 * 认证由宿主决定：tumeiai.com 同域带登录 Cookie（credentials: "include"）；manju-studio 在主进程里
 * 通过 headers() 注入 `Authorization: Bearer <new-api Key>`（Key 不进渲染进程）。
 */
import type { DramaJob, DramaRedirect, RepaintCreateInput, RepaintNewView, RepaintView } from "./types";

export const DRAMA_API_PREFIX = "/api/drama/v1";

export class DramaApiError extends Error {
    readonly code: number;
    readonly reason: string;
    readonly status: number;
    constructor(message: string, code: number, status: number, reason = "") {
        super(message);
        this.name = "DramaApiError";
        this.code = code;
        this.status = status;
        this.reason = reason;
    }
}

export type DramaClientOptions = {
    /** 服务根地址，不含 /api/drama/v1；同域时传 ""（浏览器相对路径）。 */
    baseUrl: string;
    /** 每个请求附加的头，例如 Bearer Key。 */
    headers?: () => Record<string, string> | Promise<Record<string, string>>;
    credentials?: RequestCredentials;
    fetch?: typeof fetch;
};

type Envelope<T> = { code: number; data: T; msg: string; reason?: string };
export type FormValue = string | number | boolean | Blob | null | undefined | Array<string | number>;

export class DramaClient {
    private readonly opts: DramaClientOptions;
    constructor(opts: DramaClientOptions) {
        this.opts = opts;
    }

    /** 接口返回的站内地址（媒体、导出包）→ 完整地址。 */
    absolute(path: string): string {
        if (/^https?:\/\//.test(path)) return path;
        return this.opts.baseUrl.replace(/\/$/, "") + path;
    }

    async request<T>(method: string, path: string, body?: BodyInit, signal?: AbortSignal): Promise<T> {
        const doFetch = this.opts.fetch ?? fetch;
        const headers = { Accept: "application/json", ...(await this.opts.headers?.()) };
        const res = await doFetch(this.absolute(DRAMA_API_PREFIX + path), {
            method,
            body,
            headers,
            credentials: this.opts.credentials ?? "include",
            signal,
        });
        let env: Envelope<T> | null = null;
        try {
            env = (await res.json()) as Envelope<T>;
        } catch {
            throw new DramaApiError(`drama 服务返回的不是 JSON（HTTP ${res.status}）`, res.status, res.status);
        }
        if (!res.ok || env.code !== 0) throw new DramaApiError(env.msg || `请求失败（HTTP ${res.status}）`, env.code || res.status, res.status, env.reason ?? "");
        return env.data;
    }

    get<T>(path: string, query?: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<T> {
        const q = query
            ? Object.entries(query)
                  .filter(([, v]) => v !== undefined && v !== "")
                  .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
                  .join("&")
            : "";
        return this.request<T>("GET", q ? `${path}?${q}` : path, undefined, signal);
    }

    /** 表单提交（application/x-www-form-urlencoded 或带文件时 multipart）。数组按同名字段重复提交。 */
    postForm<T = DramaRedirect>(path: string, data: Record<string, FormValue> = {}, signal?: AbortSignal): Promise<T> {
        const hasFile = Object.values(data).some((v) => typeof Blob !== "undefined" && v instanceof Blob);
        if (hasFile) {
            const form = new FormData();
            for (const [k, v] of Object.entries(data)) appendForm(form, k, v);
            return this.request<T>("POST", path, form, signal);
        }
        const params = new URLSearchParams();
        for (const [k, v] of Object.entries(data)) {
            if (v === undefined || v === null) continue;
            if (Array.isArray(v)) v.forEach((x) => params.append(k, String(x)));
            else params.append(k, String(v));
        }
        return this.request<T>("POST", path, params, signal);
    }

    // ---------- 重绘（风格转绘） ----------

    repaintDefaults(signal?: AbortSignal): Promise<RepaintNewView> {
        return this.get<RepaintNewView>("/style-transfer", undefined, signal);
    }

    /** 新建重绘作品并开始准备素材，返回作品 ID。 */
    async createRepaint(input: RepaintCreateInput, signal?: AbortSignal): Promise<string> {
        const r = await this.postForm<DramaRedirect>("/style-transfer/new", { source_video: input.source, style_video: input.style ?? undefined, title: input.title ?? "", duration: input.duration ?? 20, instruction: input.instruction, model: input.model || undefined }, signal);
        const pid = projectIdFromRedirect(r.redirect);
        if (!pid) throw new DramaApiError("新建重绘没有返回作品", 500, 500);
        return pid;
    }

    repaint(pid: string, signal?: AbortSignal): Promise<RepaintView> {
        return this.get<RepaintView>(`/p/${encodeURIComponent(pid)}/style-transfer`, undefined, signal);
    }

    generateRepaint(pid: string): Promise<DramaRedirect> {
        return this.postForm(`/p/${encodeURIComponent(pid)}/style-transfer/generate`);
    }

    resumeRepaint(pid: string): Promise<DramaRedirect> {
        return this.postForm(`/p/${encodeURIComponent(pid)}/style-transfer/resume-import`);
    }

    /** 用同一份素材新建一个分镜优化项目并生成，返回新作品 ID。 */
    async optimizeRepaint(pid: string): Promise<string | null> {
        const r = await this.postForm<DramaRedirect>(`/p/${encodeURIComponent(pid)}/style-transfer/optimize`);
        return projectIdFromRedirect(r.redirect);
    }

    // ---------- 任务 ----------

    async jobs(pid: string, signal?: AbortSignal): Promise<DramaJob[]> {
        const d = await this.get<{ job_list: DramaJob[] }>(`/p/${encodeURIComponent(pid)}/jobs`, undefined, signal);
        return d.job_list ?? [];
    }

    cancelJob(jobId: string): Promise<DramaRedirect> {
        return this.postForm(`/jobs/${encodeURIComponent(jobId)}/cancel`);
    }
}

function appendForm(form: FormData, key: string, v: FormValue) {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((x) => form.append(key, String(x)));
    else if (typeof Blob !== "undefined" && v instanceof Blob) form.append(key, v, (v as File).name || key);
    else form.append(key, String(v));
}

/** 「/p/<作品ID>/…」→ 作品 ID。 */
export function projectIdFromRedirect(redirect: string | undefined): string | null {
    const m = /\/p\/([^/?#]+)/.exec(redirect ?? "");
    return m?.[1] ? decodeURIComponent(m[1]) : null;
}

/**
 * 重绘作品页：状态、任务进度、原片 / 风格参考 / 结果三段视频、操作（开始重绘、继续解析、优化重做）。
 * 视频地址由宿主换成能播放的地址（resolveMedia）：网页同域直接用；manju-studio 先经主进程下载到本机再播放。
 */
import { useEffect, useState, type ReactNode } from "react";

import { REPAINT_STATUS_LABEL, isActiveJob, type DramaJob, type RepaintView } from "../types";

export type RepaintActions = {
    generate: () => Promise<void>;
    resume: () => Promise<void>;
    optimize: () => Promise<void>;
};

export type RepaintStatusViewProps = {
    view: RepaintView;
    jobs: DramaJob[];
    actions: RepaintActions;
    resolveMedia: (url: string) => string | Promise<string>;
    /** 结果下载：网页给链接，客户端另存为。 */
    onDownload?: (url: string) => void;
    billingNote?: ReactNode;
    /** 宿主额外的操作（例如网页上的「查看解析」）。 */
    extra?: ReactNode;
};

const JOB_LABEL: Record<string, string> = { style_transfer_import: "准备素材与解析", style_transfer_generate: "重绘生成" };

export function RepaintStatusView({ view, jobs, actions, resolveMedia, onDownload, billingNote, extra }: RepaintStatusViewProps) {
    const cur = view.current ?? {};
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const running = jobs.filter(isActiveJob);
    const lastFailed = jobs.find((j) => j.status === "failed");
    const canGenerate = cur.can_generate ?? ["ready", "needs_review"].includes(cur.status ?? "");

    async function run(name: string, fn: () => Promise<void>) {
        setBusy(name);
        setError(null);
        try {
            await fn();
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(null);
        }
    }

    return (
        <div className="dk-repaint dk-stack">
            <div className="dk-row dk-wrap">
                <span className={`dk-pill dk-pill-${cur.status ?? "none"}`}>{REPAINT_STATUS_LABEL[cur.status ?? ""] ?? cur.status ?? "等待任务"}</span>
                <span className="dk-muted">原片开头 {cur.duration ?? 20} 秒</span>
                {cur.instruction ? <span className="dk-muted dk-ellipsis">· {cur.instruction}</span> : null}
            </div>
            {cur.error ? <div className="dk-notice dk-danger">{cur.error}</div> : null}
            {error ? <div className="dk-notice dk-danger">{error}</div> : null}

            {running.map((j) => (
                <div key={j.id} className="dk-progress-row">
                    <span className="dk-small">{JOB_LABEL[j.kind] ?? j.kind}</span>
                    <span className="dk-progress" aria-label="进度">
                        <span className="dk-progress-bar" style={{ width: `${Math.round((j.progress || 0) * 100)}%` }} />
                    </span>
                    <span className="dk-muted dk-small">{j.status === "queued" ? "排队中" : j.message || `${Math.round((j.progress || 0) * 100)}%`}</span>
                </div>
            ))}
            {!running.length && lastFailed && cur.status === "failed" ? <div className="dk-muted dk-small">上次失败：{lastFailed.message}</div> : null}

            <div className="dk-row dk-wrap">
                <button type="button" className="dk-btn dk-primary" disabled={!canGenerate || !!busy || running.length > 0} onClick={() => void run("generate", actions.generate)}>
                    {busy === "generate" ? "正在提交…" : `开始 ${cur.duration ?? 20} 秒重绘`}
                </button>
                {cur.status === "failed" && !cur.analysis ? (
                    <button type="button" className="dk-btn" disabled={!!busy || running.length > 0} onClick={() => void run("resume", actions.resume)}>
                        继续未完成的解析
                    </button>
                ) : null}
                {["ready", "needs_review", "failed"].includes(cur.status ?? "") ? (
                    <button type="button" className="dk-btn" disabled={!!busy || running.length > 0} onClick={() => void run("optimize", actions.optimize)}>
                        新建优化项目并重做
                    </button>
                ) : null}
                {extra}
                {billingNote ? <span className="dk-muted dk-small">{billingNote}</span> : null}
            </div>

            <div className="dk-grid-two">
                <MediaCard title="原始素材片段" url={view.source_url} resolve={resolveMedia} empty="片段准备完成后展示" />
                <MediaCard title="目标风格参考" url={view.style_url} resolve={resolveMedia} empty={cur.status === "importing" ? "风格素材准备完成后展示" : "没有风格参考，按目标要求定画风"} />
            </div>
            <MediaCard title="重绘结果" url={view.output_url} resolve={resolveMedia} empty="尚无生成结果" onDownload={onDownload} large />
        </div>
    );
}

function MediaCard({ title, url, resolve, empty, onDownload, large }: { title: string; url?: string | null; resolve: (u: string) => string | Promise<string>; empty: string; onDownload?: (u: string) => void; large?: boolean }) {
    const [src, setSrc] = useState<string | null>(null);
    const [err, setErr] = useState<string | null>(null);
    useEffect(() => {
        let alive = true;
        setSrc(null);
        setErr(null);
        if (!url) return;
        Promise.resolve(resolve(url))
            .then((s) => alive && setSrc(s))
            .catch((e) => alive && setErr(e instanceof Error ? e.message : String(e)));
        return () => {
            alive = false;
        };
    }, [url, resolve]);
    return (
        <section className="dk-card dk-stack">
            <div className="dk-row dk-between">
                <h3 className="dk-h3">{title}</h3>
                {url && onDownload ? (
                    <button type="button" className="dk-link" onClick={() => onDownload(url)}>
                        下载
                    </button>
                ) : null}
            </div>
            {err ? <div className="dk-notice dk-danger">{err}</div> : src ? <video className={large ? "dk-video dk-video-large" : "dk-video"} controls preload="metadata" src={src} /> : <p className="dk-muted dk-small">{url ? "正在加载…" : empty}</p>}
        </section>
    );
}

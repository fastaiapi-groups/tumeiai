// fastai: 视频高清放大（/toolbox/upscale）。上传 480P / 720P 视频，选 1.5 倍或 2 倍，后端 tuling-upscale 放大。
// 页面只做选择、预估和展示；时长、尺寸、档位和扣费都由后端按 ffprobe 结果重算。
import { App, Button, Tooltip } from "antd";
import { AlertCircle, ArrowRight, CheckCircle2, Clock3, Download, Film, LoaderCircle, Pause, Play, RefreshCw, RotateCcw, Sparkles, UploadCloud, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { WorkspacePage } from "@/components/layout/workspace-page";
import { cn } from "@/lib/utils";
import { createClientUUID } from "@/lib/client-id";
import { downloadBrowserMedia } from "@/services/browser-download";
import { fastaiUpscaleOutputSize } from "@/lib/fastai-video-upscale-size";
import { getResourceAccess, resolveResourceAccessURL, uploadResourceFile } from "@/services/api/resources";
import { createVideoUpscaleTask, getVideoUpscaleOptions, listVideoUpscaleTasks, type VideoUpscaleOptions, type VideoUpscaleTask, type VideoUpscaleTier } from "@/services/api/video-upscale-fastai";

import "./fastai-video-upscale.css";

const ACCEPT = "video/mp4,video/quicktime,.mp4,.mov";
const TIER_SHORT: Array<[number, VideoUpscaleTier["resolution"]]> = [
    [720, "720p"],
    [1080, "1080p"],
    [1440, "2k"],
    [2160, "4k"],
];

type LocalSource = {
    file: File;
    previewUrl: string;
    width: number;
    height: number;
    durationMs: number;
    resourceId?: string;
    uploaded: number;
    uploadError?: string;
    issue?: string;
};

type ScaleOption = { scale: number; width: number; height: number; tier?: VideoUpscaleTier; issue?: string; priceMicro: number };

function formatCredits(micro: number) {
    const credits = Math.max(0, micro) / 1_000_000;
    if (credits === 0) return "0";
    return String(Number(credits.toFixed(credits >= 1 ? 2 : 4)));
}

function formatSeconds(ms: number) {
    const total = Math.max(0, ms) / 1000;
    if (total < 60) return `${total.toFixed(total < 10 ? 1 : 0)} 秒`;
    const minutes = Math.floor(total / 60);
    return `${minutes} 分 ${Math.round(total - minutes * 60)} 秒`;
}

function formatClock(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
}

function formatBytes(bytes: number) {
    if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
    if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatTime(value?: string) {
    if (!value) return "";
    const date = new Date(value);
    const now = new Date();
    const hm = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
    if (date.toDateString() === now.toDateString()) return `今天 ${hm}`;
    return `${date.getMonth() + 1}月${date.getDate()}日 ${hm}`;
}

function errorText(error: unknown, fallback: string) {
    return error instanceof Error && error.message ? error.message : fallback;
}

/** 与后端一致：放大后短边取最近一档，同距取高档。 */
function outputTier(width: number, height: number) {
    const short = Math.min(width, height);
    let best = TIER_SHORT[0];
    for (const item of TIER_SHORT) if (Math.abs(item[0] - short) <= Math.abs(best[0] - short)) best = item;
    return best[1];
}

/** 与后端一致：时长向上取整，50 毫秒以内的封装误差不进位。 */
function billableSeconds(durationMs: number) {
    return Math.max(1, Math.ceil((durationMs - 50) / 1000));
}

function tierLabel(resolution: string) {
    return { "720p": "720P", "1080p": "1080P", "2k": "2K", "4k": "4K" }[resolution] || resolution.toUpperCase();
}

function isActive(task: VideoUpscaleTask) {
    return task.status === "queued" || task.status === "running";
}

function readVideoMeta(url: string): Promise<{ width: number; height: number; durationMs: number }> {
    return new Promise((resolve, reject) => {
        const video = document.createElement("video");
        video.preload = "metadata";
        video.muted = true;
        const timer = window.setTimeout(() => reject(new Error("读取视频信息超时")), 15000);
        video.onloadedmetadata = () => {
            window.clearTimeout(timer);
            resolve({ width: video.videoWidth, height: video.videoHeight, durationMs: Math.round(video.duration * 1000) });
        };
        video.onerror = () => {
            window.clearTimeout(timer);
            reject(new Error("浏览器读不出这段视频，可能不是 H.264 / H.265 编码"));
        };
        video.src = url;
    });
}

/** 资源换取可播放地址（OSS / CDN 签名地址）。 */
function useResourceUrl(resourceId?: string) {
    const [url, setUrl] = useState("");
    useEffect(() => {
        let cancelled = false;
        setUrl("");
        if (!resourceId) return;
        getResourceAccess(`resource:${resourceId}`, "display", "original")
            .then((access) => !cancelled && setUrl(resolveResourceAccessURL(access.url)))
            .catch(() => !cancelled && setUrl(""));
        return () => {
            cancelled = true;
        };
    }, [resourceId]);
    return url;
}

// ---------- 左侧：上传 ----------

function SourceDropzone({ options, source, onPick, onClear }: { options?: VideoUpscaleOptions; source: LocalSource | null; onPick: (file: File) => void; onClear: () => void }) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);
    const pick = () => inputRef.current?.click();
    const onDrop = (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files?.[0];
        if (file) onPick(file);
    };
    const input = (
        <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            hidden
            onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) onPick(file);
            }}
        />
    );
    if (!source) {
        return (
            <div
                className={cn("vu-drop", dragging && "is-dragging")}
                role="button"
                tabIndex={0}
                onClick={pick}
                onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && pick()}
                onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
            >
                {input}
                <span className="vu-drop-icon">
                    <UploadCloud aria-hidden />
                </span>
                <strong>点击或拖入要放大的视频</strong>
                <span>
                    MP4 / MOV · 480P、720P · {options?.minSeconds ?? 1}–{options?.maxSeconds ?? 120} 秒
                </span>
            </div>
        );
    }
    const uploading = !source.resourceId && !source.uploadError && !source.issue;
    const percent = source.file.size > 0 ? Math.round((source.uploaded / source.file.size) * 100) : 0;
    return (
        <div className={cn("vu-source", source.issue && "has-issue")}>
            {input}
            <div className="vu-source-media">
                <video src={source.previewUrl} muted playsInline preload="metadata" />
                <span className="vu-source-badge">
                    {source.width}×{source.height}
                </span>
            </div>
            <div className="vu-source-info">
                <strong title={source.file.name}>{source.file.name}</strong>
                <span>
                    {formatSeconds(source.durationMs)} · {formatBytes(source.file.size)}
                </span>
                {source.issue ? (
                    <em className="vu-source-issue">
                        <AlertCircle aria-hidden />
                        {source.issue}
                    </em>
                ) : source.uploadError ? (
                    <em className="vu-source-issue">
                        <AlertCircle aria-hidden />
                        {source.uploadError}
                    </em>
                ) : uploading ? (
                    <div className="vu-upload-bar" aria-label={`上传中 ${percent}%`}>
                        <i style={{ width: `${percent}%` }} />
                        <b>上传中 {percent}%</b>
                    </div>
                ) : (
                    <em className="vu-source-ready">
                        <CheckCircle2 aria-hidden />
                        已上传
                    </em>
                )}
            </div>
            <div className="vu-source-actions">
                <Tooltip title="换一个视频">
                    <button type="button" className="vu-icon-btn" onClick={pick} aria-label="换一个视频">
                        <RefreshCw aria-hidden />
                    </button>
                </Tooltip>
                <Tooltip title="移除">
                    <button type="button" className="vu-icon-btn" onClick={onClear} aria-label="移除视频">
                        <X aria-hidden />
                    </button>
                </Tooltip>
            </div>
        </div>
    );
}

// ---------- 右侧：前后对比播放器 ----------

function CompareViewer({ beforeUrl, afterUrl, beforeLabel, afterLabel }: { beforeUrl: string; afterUrl: string; beforeLabel: string; afterLabel: string }) {
    const frameRef = useRef<HTMLDivElement>(null);
    const beforeRef = useRef<HTMLVideoElement>(null);
    const afterRef = useRef<HTMLVideoElement>(null);
    const [split, setSplit] = useState(50);
    const [playing, setPlaying] = useState(false);
    const [muted, setMuted] = useState(false);
    const [time, setTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const dragging = useRef(false);

    const moveTo = useCallback((clientX: number) => {
        const rect = frameRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0) return;
        setSplit(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
    }, []);
    const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
        if ((event.target as HTMLElement).closest(".vu-compare-controls")) return;
        dragging.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        moveTo(event.clientX);
    };
    const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (dragging.current) moveTo(event.clientX);
    };
    const onPointerUp = () => {
        dragging.current = false;
    };

    const toggle = () => {
        const after = afterRef.current;
        const before = beforeRef.current;
        if (!after) return;
        if (after.paused) {
            if (before) before.currentTime = after.currentTime;
            void after.play().catch(() => undefined);
            void before?.play().catch(() => undefined);
        } else {
            after.pause();
            before?.pause();
        }
    };
    // 成片是主时钟，原片跟随；偏差超过 0.15 秒时对齐。
    const onTime = () => {
        const after = afterRef.current;
        const before = beforeRef.current;
        if (!after) return;
        setTime(after.currentTime);
        if (before && Math.abs(before.currentTime - after.currentTime) > 0.15) before.currentTime = after.currentTime;
    };
    const seek = (value: number) => {
        if (afterRef.current) afterRef.current.currentTime = value;
        if (beforeRef.current) beforeRef.current.currentTime = value;
        setTime(value);
    };

    return (
        <div className="vu-compare">
            <div ref={frameRef} className="vu-compare-frame" style={{ "--vu-split": `${split}%` } as CSSProperties} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
                <video
                    ref={afterRef}
                    className="vu-compare-after"
                    src={afterUrl}
                    playsInline
                    loop
                    muted={muted}
                    preload="auto"
                    onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
                    onTimeUpdate={onTime}
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                />
                <video ref={beforeRef} className="vu-compare-before" src={beforeUrl} playsInline loop muted preload="auto" />
                <span className="vu-compare-tag is-before">原片 · {beforeLabel}</span>
                <span className="vu-compare-tag is-after">高清 · {afterLabel}</span>
                <div className="vu-compare-handle" aria-hidden>
                    <span />
                </div>
                <input className="vu-compare-range" type="range" min={0} max={100} step={0.5} value={split} aria-label="拖动对比原片和高清" onChange={(event) => setSplit(Number(event.target.value))} />
                <div className="vu-compare-controls">
                    <button type="button" className="vu-play" onClick={toggle} aria-label={playing ? "暂停" : "播放"}>
                        {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
                    </button>
                    <input
                        className="vu-seek"
                        type="range"
                        min={0}
                        max={duration || 0}
                        step={0.05}
                        value={time}
                        aria-label="播放进度"
                        style={{ "--vu-progress": `${duration > 0 ? (time / duration) * 100 : 0}%` } as CSSProperties}
                        onChange={(event) => seek(Number(event.target.value))}
                    />
                    <span className="vu-clock">
                        {formatClock(time)} / {formatClock(duration)}
                    </span>
                    <button type="button" className="vu-play is-ghost" onClick={() => setMuted((value) => !value)} aria-label={muted ? "打开声音" : "静音"} aria-pressed={muted}>
                        {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
                    </button>
                </div>
            </div>
        </div>
    );
}

function TaskStage({ task, onRetry, retrying }: { task: VideoUpscaleTask; onRetry: (task: VideoUpscaleTask) => void; retrying: boolean }) {
    const { message } = App.useApp();
    const sourceUrl = useResourceUrl(task.plan.sourceResourceId);
    const resultUrl = useResourceUrl(task.status === "succeeded" ? task.resultResourceId : undefined);
    const plan = task.plan;
    const beforeLabel = `${plan.sourceWidth}×${plan.sourceHeight}`;
    const afterLabel = `${task.resultWidth || plan.outputWidth}×${task.resultHeight || plan.outputHeight}`;
    const download = async () => {
        if (!task.resultResourceId) return;
        const base = (plan.sourceName || "视频").replace(/\.[^.]+$/, "");
        try {
            await downloadBrowserMedia({ fileName: `${base}_${tierLabel(plan.resolution)}.mp4`, storageKey: `resource:${task.resultResourceId}` });
        } catch (error) {
            message.error(errorText(error, "下载失败"));
        }
    };

    return (
        <div className="vu-result">
            <header className="vu-result-head">
                <div className="vu-result-title">
                    <h2 title={plan.sourceName}>{plan.sourceName || "视频高清放大"}</h2>
                    <div className="vu-chips">
                        <span className="vu-chip">{beforeLabel}</span>
                        <ArrowRight className="vu-chip-arrow" aria-hidden />
                        <span className="vu-chip is-accent">
                            {afterLabel} · {tierLabel(plan.resolution)}
                        </span>
                        <span className="vu-chip">放大 {plan.scale} 倍</span>
                        <span className="vu-chip">{formatSeconds(plan.sourceDurationMs)}</span>
                        <span className="vu-chip">{task.status === "succeeded" && task.chargedMicrocredits ? `消耗 ${formatCredits(task.chargedMicrocredits)} 积分` : `预计 ${formatCredits(plan.estimateMicrocredits)} 积分`}</span>
                    </div>
                </div>
                {task.status === "succeeded" ? (
                    <Button type="primary" icon={<Download aria-hidden />} onClick={() => void download()} disabled={!task.resultResourceId}>
                        下载高清视频
                    </Button>
                ) : task.status === "failed" || task.status === "cancelled" ? (
                    <Button icon={<RotateCcw aria-hidden />} loading={retrying} onClick={() => onRetry(task)}>
                        重新放大
                    </Button>
                ) : null}
            </header>

            {task.status === "succeeded" && resultUrl && sourceUrl ? (
                <CompareViewer beforeUrl={sourceUrl} afterUrl={resultUrl} beforeLabel={beforeLabel} afterLabel={afterLabel} />
            ) : (
                <div className="vu-progress-stage">
                    {sourceUrl ? <video className="vu-progress-bg" src={sourceUrl} muted loop autoPlay playsInline /> : null}
                    <div className="vu-progress-card">
                        {task.status === "failed" || task.status === "cancelled" ? (
                            <>
                                <AlertCircle className="vu-progress-icon is-error" aria-hidden />
                                <strong>{task.status === "cancelled" ? "已取消" : "放大失败"}</strong>
                                <p>{task.error || "请稍后重试"}，预扣的积分会自动退回</p>
                            </>
                        ) : task.status === "succeeded" ? (
                            <>
                                <LoaderCircle className="vu-progress-icon vu-spin" aria-hidden />
                                <strong>正在加载高清视频…</strong>
                            </>
                        ) : (
                            <>
                                <div className={cn("vu-progress-ring", !(task.progress > 5) && "is-indeterminate")} style={{ "--vu-ring": `${Math.max(4, Math.min(99, task.progress || 0))}%` } as CSSProperties}>
                                    <Sparkles aria-hidden />
                                </div>
                                <Elapsed since={task.createdAt} />
                                <strong>{task.status === "queued" ? "排队中" : "AI 正在逐帧放大"}</strong>
                                <p>{task.stage || "等待显卡"} · 通常 1–5 分钟，可以离开页面，完成后在这里查看</p>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

function Elapsed({ since }: { since: string }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, []);
    const seconds = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
    return (
        <span className="vu-elapsed" aria-label="已用时间">
            {formatClock(seconds)}
        </span>
    );
}

// ---------- 历史记录 ----------

function HistoryCard({ task, selected, onSelect }: { task: VideoUpscaleTask; selected: boolean; onSelect: () => void }) {
    const status =
        task.status === "succeeded"
            ? { text: "已完成", cls: "is-done", icon: <CheckCircle2 aria-hidden /> }
            : task.status === "failed" || task.status === "cancelled"
              ? { text: task.status === "cancelled" ? "已取消" : "失败", cls: "is-error", icon: <AlertCircle aria-hidden /> }
              : { text: task.status === "queued" ? "排队中" : "放大中", cls: "is-running", icon: <LoaderCircle className="vu-spin" aria-hidden /> };
    return (
        <button type="button" className={cn("vu-history-card", selected && "is-selected")} onClick={onSelect} aria-pressed={selected}>
            <span className="vu-history-thumb">
                <Film aria-hidden />
                <b className="vu-history-tier">{tierLabel(task.plan.resolution)}</b>
            </span>
            <span className="vu-history-body">
                <strong title={task.plan.sourceName}>{task.plan.sourceName || "视频"}</strong>
                <span>
                    {task.plan.sourceWidth}×{task.plan.sourceHeight} → {task.plan.outputWidth}×{task.plan.outputHeight}
                </span>
                <span className="vu-history-meta">
                    <i className={cn("vu-status", status.cls)}>
                        {status.icon}
                        {status.text}
                    </i>
                    <time>{formatTime(task.createdAt)}</time>
                </span>
            </span>
        </button>
    );
}

// ---------- 页面 ----------

export default function FastaiVideoUpscalePage() {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const [source, setSource] = useState<LocalSource | null>(null);
    const [scale, setScale] = useState(2);
    const [submitting, setSubmitting] = useState(false);
    const [retryingId, setRetryingId] = useState("");
    const [selectedId, setSelectedId] = useState("");
    const uploadSeq = useRef(0);

    const optionsQuery = useQuery({ queryKey: ["fastai-video-upscale", "options"], queryFn: getVideoUpscaleOptions, staleTime: 60_000 });
    const tasksQuery = useQuery({
        queryKey: ["fastai-video-upscale", "tasks"],
        queryFn: listVideoUpscaleTasks,
        refetchInterval: (query) => ((query.state.data ?? []).some(isActive) ? 4000 : false),
    });
    const options = optionsQuery.data;
    const tasks = tasksQuery.data ?? [];
    const selected = tasks.find((task) => task.id === selectedId) ?? tasks[0];

    useEffect(() => {
        if (options?.defaultScale) setScale(options.defaultScale);
    }, [options?.defaultScale]);
    useEffect(() => {
        const url = source?.previewUrl;
        return () => {
            if (url) URL.revokeObjectURL(url);
        };
    }, [source?.previewUrl]);

    const tierPrice = useCallback((resolution: string) => options?.tiers.find((tier) => tier.resolution === resolution), [options]);

    const scaleOptions: ScaleOption[] = useMemo(() => {
        const scales = options?.scales?.length ? options.scales : [1.5, 2];
        return scales.map((value) => {
            if (!source || source.issue) return { scale: value, width: 0, height: 0, priceMicro: 0 };
            const size = fastaiUpscaleOutputSize(source.width, source.height, value);
            const width = size?.width ?? 0;
            const height = size?.height ?? 0;
            const tier = tierPrice(outputTier(width, height));
            let issue = "";
            if (!size) issue = "视频太小，无法放大";
            else if (!tier?.available) issue = `暂不支持输出 ${tierLabel(outputTier(width, height))}`;
            return { scale: value, width, height, tier, issue, priceMicro: tier?.unitPriceMicrocredits ?? 0 };
        });
    }, [options, source, tierPrice]);

    // 当前倍数不可用时自动换到可用的那个。
    useEffect(() => {
        const current = scaleOptions.find((item) => item.scale === scale);
        if (current?.issue) {
            const fallback = scaleOptions.find((item) => !item.issue && item.width > 0);
            if (fallback) setScale(fallback.scale);
        }
    }, [scale, scaleOptions]);

    const chosen = scaleOptions.find((item) => item.scale === scale);
    const seconds = source ? billableSeconds(source.durationMs) : 0;
    const estimate = chosen && !chosen.issue ? chosen.priceMicro * seconds : 0;

    const pickFile = async (file: File) => {
        const lower = file.name.toLowerCase();
        if (!(file.type === "video/mp4" || file.type === "video/quicktime" || lower.endsWith(".mp4") || lower.endsWith(".mov"))) {
            message.error("只支持 MP4 或 MOV 视频");
            return;
        }
        const maxBytes = options?.maxBytes ?? 512 * 1024 * 1024;
        if (file.size > maxBytes) {
            message.error(`视频不能超过 ${formatBytes(maxBytes)}`);
            return;
        }
        const previewUrl = URL.createObjectURL(file);
        let meta: { width: number; height: number; durationMs: number };
        try {
            meta = await readVideoMeta(previewUrl);
        } catch (error) {
            URL.revokeObjectURL(previewUrl);
            message.error(errorText(error, "读不出这段视频"));
            return;
        }
        const maxShort = options?.maxSourceShortEdge ?? 768;
        const minSeconds = options?.minSeconds ?? 1;
        const maxSeconds = options?.maxSeconds ?? 120;
        let issue = "";
        if (!meta.width || !meta.height) issue = "读不出视频尺寸";
        else if (Math.min(meta.width, meta.height) > maxShort) issue = `已经是高清了：只能放大短边不超过 ${maxShort} 的视频（480P、720P）`;
        else if (meta.durationMs < minSeconds * 1000 || meta.durationMs > maxSeconds * 1000 + 50) issue = `时长要在 ${minSeconds}–${maxSeconds} 秒之间`;
        const next: LocalSource = { file, previewUrl, ...meta, uploaded: 0, issue: issue || undefined };
        setSource(next);
        if (issue) return;
        const seq = ++uploadSeq.current;
        try {
            const resource = await uploadResourceFile(file, "video", { ...meta, fileName: file.name }, (uploaded) => {
                if (seq === uploadSeq.current) setSource((current) => (current && current.previewUrl === previewUrl ? { ...current, uploaded } : current));
            });
            if (seq === uploadSeq.current) setSource((current) => (current && current.previewUrl === previewUrl ? { ...current, resourceId: resource.id, uploaded: file.size } : current));
        } catch (error) {
            if (seq === uploadSeq.current) setSource((current) => (current && current.previewUrl === previewUrl ? { ...current, uploadError: errorText(error, "上传失败，请重试") } : current));
        }
    };

    const clearSource = () => {
        uploadSeq.current++;
        setSource(null);
    };

    const submit = async (input: { resourceId: string; scale: number; sourceName: string }) => {
        const task = await createVideoUpscaleTask({ ...input, idempotencyKey: createClientUUID() });
        queryClient.setQueryData<VideoUpscaleTask[]>(["fastai-video-upscale", "tasks"], (current) => [task, ...(current ?? []).filter((item) => item.id !== task.id)]);
        setSelectedId(task.id);
        void queryClient.invalidateQueries({ queryKey: ["fastai-video-upscale", "tasks"] });
        return task;
    };

    const start = async () => {
        if (!source?.resourceId || !chosen || chosen.issue) return;
        setSubmitting(true);
        try {
            await submit({ resourceId: source.resourceId, scale, sourceName: source.file.name });
            message.success("已开始放大，完成后可在右侧对比和下载");
            clearSource();
        } catch (error) {
            message.error(errorText(error, "提交失败"));
        } finally {
            setSubmitting(false);
        }
    };

    const retry = async (task: VideoUpscaleTask) => {
        setRetryingId(task.id);
        try {
            await submit({ resourceId: task.plan.sourceResourceId, scale: task.plan.scale, sourceName: task.plan.sourceName });
        } catch (error) {
            message.error(errorText(error, "提交失败"));
        } finally {
            setRetryingId("");
        }
    };

    const unavailable = options && !options.available;
    const canSubmit = !!source?.resourceId && !!chosen && !chosen.issue && !unavailable;
    const activeCount = tasks.filter(isActive).length;

    return (
        <WorkspacePage fluid scroll={false} className="vu-page">
            <div className="vu-shell">
                <aside className="vu-panel" aria-label="视频高清放大设置">
                    <header className="vu-panel-head">
                        <span className="vu-panel-mark">
                            <Sparkles aria-hidden />
                        </span>
                        <div>
                            <h1>视频高清放大</h1>
                            <p>AI 逐帧补细节，保留原声，最高到 2K</p>
                        </div>
                    </header>

                    <div className="vu-panel-scroll">
                        {unavailable ? (
                            <div className="vu-notice">
                                <AlertCircle aria-hidden />
                                {options?.reason || "视频高清放大暂未开放"}
                            </div>
                        ) : null}

                        <section className="vu-field">
                            <div className="vu-field-label">
                                <span>1</span>选择视频
                            </div>
                            <SourceDropzone options={options} source={source} onPick={(file) => void pickFile(file)} onClear={clearSource} />
                        </section>

                        <section className="vu-field">
                            <div className="vu-field-label">
                                <span>2</span>放大倍数
                            </div>
                            <div className="vu-scales" role="radiogroup" aria-label="放大倍数">
                                {scaleOptions.map((item) => {
                                    const active = item.scale === scale;
                                    const disabled = !!item.issue;
                                    return (
                                        <button key={item.scale} type="button" role="radio" aria-checked={active} disabled={disabled} className={cn("vu-scale", active && "is-active")} onClick={() => setScale(item.scale)} title={item.issue}>
                                            <span className="vu-scale-top">
                                                <b>{item.scale}×</b>
                                                {item.tier ? <em>{tierLabel(item.tier.resolution)}</em> : null}
                                            </span>
                                            <span className="vu-scale-size">{item.width > 0 ? `${item.width}×${item.height}` : item.scale === 2 ? "细节更多" : "更快更省"}</span>
                                            <span className="vu-scale-price">{item.issue ? item.issue : item.priceMicro > 0 ? `${formatCredits(item.priceMicro)} 积分/秒` : "上传后显示价格"}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        <section className="vu-field">
                            <div className="vu-field-label">
                                <span>3</span>价格
                            </div>
                            <div className="vu-price-table" role="table" aria-label="按输出分辨率计价">
                                {(options?.tiers ?? []).map((tier) => {
                                    const current = chosen?.tier?.resolution === tier.resolution && !!source && !chosen.issue;
                                    return (
                                        <div key={tier.resolution} role="row" className={cn("vu-price-row", current && "is-current", !tier.available && "is-off")}>
                                            <span role="cell">{tier.label}</span>
                                            <span role="cell">{tier.available ? `${formatCredits(tier.unitPriceMicrocredits)} 积分/秒` : "即将开放"}</span>
                                        </div>
                                    );
                                })}
                            </div>
                            <p className="vu-hint">按原视频秒数 × 放大后分辨率计费，失败不扣费。</p>
                        </section>
                    </div>

                    <footer className="vu-panel-foot">
                        <div className="vu-estimate">
                            <span>预计消耗</span>
                            <strong>
                                {estimate > 0 ? formatCredits(estimate) : "—"}
                                <small>积分</small>
                            </strong>
                            {estimate > 0 && chosen?.tier ? (
                                <em>
                                    {seconds} 秒 × {formatCredits(chosen.priceMicro)}（{tierLabel(chosen.tier.resolution)}）
                                </em>
                            ) : null}
                        </div>
                        <Button type="primary" size="large" block className="vu-submit" icon={<Sparkles aria-hidden />} loading={submitting} disabled={!canSubmit} onClick={() => void start()}>
                            {source && !source.resourceId && !source.issue && !source.uploadError ? "等待上传完成…" : "开始放大"}
                        </Button>
                        <p>支持 H.264 / H.265，帧率不超过 {options?.maxFps ?? 30} fps，成片保存到资产库</p>
                    </footer>
                </aside>

                <section className="vu-main">
                    <div className="vu-stage">
                        {selected ? (
                            <TaskStage key={selected.id} task={selected} onRetry={(task) => void retry(task)} retrying={retryingId === selected.id} />
                        ) : (
                            <div className="vu-empty">
                                <div className="vu-empty-art" aria-hidden>
                                    <span className="is-low">480P</span>
                                    <ArrowRight />
                                    <span className="is-high">2K</span>
                                </div>
                                <h2>让模糊的视频变清晰</h2>
                                <p>适合 AI 生成的 480P / 720P 短剧、口播和素材，放大后画面更锐利，声音原样保留。</p>
                                <ol className="vu-steps">
                                    <li>
                                        <UploadCloud aria-hidden />
                                        上传视频
                                    </li>
                                    <li>
                                        <Sparkles aria-hidden />
                                        选择倍数
                                    </li>
                                    <li>
                                        <Download aria-hidden />
                                        对比并下载
                                    </li>
                                </ol>
                            </div>
                        )}
                    </div>

                    <div className="vu-history">
                        <div className="vu-history-head">
                            <h3>放大记录</h3>
                            <span>
                                {activeCount > 0 ? (
                                    <>
                                        <LoaderCircle className="vu-spin" aria-hidden />
                                        {activeCount} 个进行中
                                    </>
                                ) : tasks.length > 0 ? (
                                    <>
                                        <Clock3 aria-hidden />
                                        最近 {tasks.length} 条
                                    </>
                                ) : null}
                            </span>
                        </div>
                        {tasksQuery.isLoading ? (
                            <div className="vu-history-empty">正在读取…</div>
                        ) : tasks.length === 0 ? (
                            <div className="vu-history-empty">还没有放大记录</div>
                        ) : (
                            <div className="vu-history-list">
                                {tasks.map((task) => (
                                    <HistoryCard key={task.id} task={task} selected={task.id === selected?.id} onSelect={() => setSelectedId(task.id)} />
                                ))}
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </WorkspacePage>
    );
}

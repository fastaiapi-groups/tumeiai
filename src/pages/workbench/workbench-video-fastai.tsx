// fastai: 工作台视频的加载方式。静止时显示后端封面，没有封面才排队取首帧；播放用签名地址（浏览器可缓存），鼠标移开即停止下载。
import { useEffect, useMemo, useRef, useState } from "react";

import { attachVideoSource, createLoadSlots } from "@/lib/video-load-fastai";
import { cn } from "@/lib/utils";
import { creationThumbnailPollFastai } from "@/pages/create/creation-result-thumbnail-fastai";
import { getResourceAccess, resolveResourceAccessURL, resourceStorageKey } from "@/services/api/resources";

import type { WorkbenchOutput } from "./workbench-batches";

const FIRST_FRAME_CONCURRENCY = 3;
const FIRST_FRAME_TIMEOUT_MS = 30_000;
const FIRST_FRAME_MAX_TRIES = 3;
const FIRST_FRAME_MAX_WIDTH = 480;
const NEAR_MARGIN = "200px";

const firstFrameSlots = createLoadSlots(FIRST_FRAME_CONCURRENCY);

type VideoSource = Pick<WorkbenchOutput, "resourceId" | "url">;

/** 依次尝试：签名地址、重新签发的地址、原来的登录态地址。 */
export async function resolveWorkbenchVideoUrl({ resourceId, url }: VideoSource, attempt: number) {
    if (!resourceId || attempt >= 2) return url;
    try {
        const access = await getResourceAccess(resourceStorageKey(resourceId), "display", "playback", "", { forceRefresh: attempt > 0 });
        const resolved = resolveResourceAccessURL(access.url);
        // 本站签名地址在时间窗内不变。带上实际版本，H.265 转码完成后不会继续命中缓存里的原片；对象存储地址不能加参数。
        return resolved.includes("/public/resources/") ? `${resolved}&rev=${access.actualVariant}` : resolved;
    } catch {
        return url;
    }
}

function useVideoSource(output: WorkbenchOutput): VideoSource {
    const { resourceId, url } = output;
    // 任务轮询会重建 output 对象，按内容保持引用，避免播放中重新加载。
    return useMemo(() => ({ resourceId, url }), [resourceId, url]);
}

/** 后端截取的封面。undefined 表示还在等，空串表示没有封面。 */
function useVideoCover(output: WorkbenchOutput, enabled: boolean) {
    const { resourceId, thumbUrl } = output;
    const known = thumbUrl || (resourceId ? undefined : "");
    const [cover, setCover] = useState<string>();
    const waiting = known === undefined && cover === undefined;

    useEffect(() => {
        if (!enabled || !waiting || !resourceId) return;
        let active = true;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const load = async (attempt: number) => {
            try {
                const access = await getResourceAccess(resourceStorageKey(resourceId), "display", "thumbnail", "", { forceRefresh: attempt > 0 });
                if (!active) return;
                const poll = creationThumbnailPollFastai(access, attempt);
                if (poll.generating && poll.delay !== null) timer = setTimeout(() => void load(attempt + 1), poll.delay);
                else setCover(poll.display === "original" ? "" : poll.display);
            } catch {
                if (active) setCover("");
            }
        };
        void load(0);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [enabled, resourceId, waiting]);

    return { cover: known ?? cover, dropCover: () => setCover("") };
}

function drawFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement | null) {
    if (!canvas || video.readyState < 2 || !video.videoWidth) return false;
    const scale = Math.min(1, FIRST_FRAME_MAX_WIDTH / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return true;
}

/** 卡片里的视频：静止时只显示封面或首帧，不占用连接；悬停时才加载播放。 */
export function WorkbenchTileVideo({ output, hovered, onSize, onFail }: { output: WorkbenchOutput; hovered: boolean; onSize: (width: number, height: number) => void; onFail: () => void }) {
    const source = useVideoSource(output);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
    const { cover: poster, dropCover } = useVideoCover(output, near);
    const [drawn, setDrawn] = useState(false);
    const [tries, setTries] = useState(0);
    const [playing, setPlaying] = useState(false);
    const hasPicture = Boolean(poster) || drawn;
    const callbacks = useRef({ onSize, onFail, hasPicture });
    callbacks.current = { onSize, onFail, hasPicture };

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || drawn || typeof IntersectionObserver === "undefined") return;
        const observer = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { rootMargin: NEAR_MARGIN });
        observer.observe(canvas);
        return () => observer.disconnect();
    }, [drawn, poster]);

    // 滚出附近区域或开始悬停时让出名额，悬停播放会顺带画出首帧。
    useEffect(() => {
        if (poster !== "" || drawn || hovered || !near || tries >= FIRST_FRAME_MAX_TRIES) return;
        return firstFrameSlots.request((done) => {
            const video = document.createElement("video");
            video.muted = true;
            video.playsInline = true;
            video.preload = "metadata";
            const draw = () => {
                if (!drawFrame(video, canvasRef.current)) return;
                setDrawn(true);
                done();
            };
            video.onloadedmetadata = () => {
                callbacks.current.onSize(video.videoWidth, video.videoHeight);
                // 部分浏览器只读元数据时不解码画面，轻微跳转可触发首帧。
                video.currentTime = 0.001;
            };
            video.onloadeddata = draw;
            video.onseeked = draw;
            const detach = attachVideoSource(video, (attempt) => resolveWorkbenchVideoUrl(source, attempt), {
                onFail: () => {
                    done();
                    callbacks.current.onFail();
                },
            });
            const timeout = setTimeout(() => {
                done();
                setTries((value) => value + 1);
            }, FIRST_FRAME_TIMEOUT_MS);
            return () => {
                clearTimeout(timeout);
                video.onloadedmetadata = video.onloadeddata = video.onseeked = null;
                detach();
            };
        });
    }, [drawn, hovered, near, poster, source, tries]);

    useEffect(() => {
        const video = videoRef.current;
        if (!hovered || !video) return;
        const detach = attachVideoSource(video, (attempt) => resolveWorkbenchVideoUrl(source, attempt), {
            play: true,
            onFail: () => {
                if (!callbacks.current.hasPicture) callbacks.current.onFail();
            },
        });
        return () => {
            detach();
            setPlaying(false);
        };
        // 封面和首帧只影响失败提示，悬停期间才到也不应让播放重新开始。
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hovered, source]);

    return (
        <>
            {poster ? <img src={poster} alt="" loading="lazy" onLoad={(event) => onSize(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)} onError={output.thumbUrl ? onFail : dropCover} /> : <canvas ref={canvasRef} aria-hidden />}
            <video
                ref={videoRef}
                className={cn("wb-tile-hover-video", playing && "is-playing")}
                muted
                loop
                playsInline
                preload="auto"
                onLoadedMetadata={(event) => onSize(event.currentTarget.videoWidth, event.currentTarget.videoHeight)}
                onLoadedData={(event) => {
                    if (!poster && !drawn && drawFrame(event.currentTarget, canvasRef.current)) setDrawn(true);
                }}
                onPlaying={() => setPlaying(true)}
            />
        </>
    );
}

/** 预览弹窗里的播放器，关闭或切换作品时停止下载。 */
export function WorkbenchViewerVideo({ output, onSize, onFail }: { output: WorkbenchOutput; onSize: (width: number, height: number) => void; onFail: () => void }) {
    const source = useVideoSource(output);
    const { cover } = useVideoCover(output, true);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const failRef = useRef(onFail);
    failRef.current = onFail;

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        return attachVideoSource(video, (attempt) => resolveWorkbenchVideoUrl(source, attempt), { onFail: () => failRef.current() });
    }, [source]);

    return <video ref={videoRef} poster={output.posterUrl || cover || undefined} controls autoPlay playsInline onLoadedMetadata={(event) => onSize(event.currentTarget.videoWidth, event.currentTarget.videoHeight)} />;
}

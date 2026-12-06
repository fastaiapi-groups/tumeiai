// fastai: 从本集剧情段视频里截取任意一帧，作为本段参考图。
// 播放器只负责定位画面；截图从原视频文件按同一时间点抽帧（captureVideoFrames），再作为图片上传并加入本段参考。
import { useEffect, useRef, useState } from "react";
import { App, Button, Select } from "antd";
import { Camera, SkipBack, SkipForward } from "lucide-react";

import { AppModal } from "@/components/ui/product/app-modal";
import { captureVideoFrames, formatVideoFrameTime } from "@/lib/canvas/canvas-video-frame";
import type { DramaSegment } from "@/services/api/drama";
import { getMediaBlob } from "@/services/file-storage";
import { uploadResourceFile } from "@/services/api/resources";
import { useResourceMediaUrl } from "../drama-shared";
import "./segment-video-frame-fastai.css";

/** 能截帧的段：有视频文件即可，过期、失败（后处理失败）的视频画面也能用。 */
export function frameSourceSegmentsFastai(segments: DramaSegment[] | undefined) {
    return (segments || []).filter((segment) => segment.videoResourceId && (segment.videoStatus === "ready" || segment.videoStatus === "stale" || segment.videoStatus === "failed"));
}

/** 默认打开上一段（最常见：取上一段中间某个画面），没有就取本段自己的视频，再退到第一个有视频的段。 */
function defaultSource(sources: DramaSegment[], current: DramaSegment) {
    return sources.find((segment) => segment.index === current.index - 1) || sources.find((segment) => segment.id === current.id) || sources[0];
}

export function VideoFramePickerFastai({
    open,
    current,
    segments,
    onClose,
    onPick,
}: {
    open: boolean;
    current: DramaSegment;
    segments: DramaSegment[] | undefined;
    onClose: () => void;
    onPick: (resourceId: string, name: string) => Promise<unknown>;
}) {
    const { message } = App.useApp();
    const sources = frameSourceSegmentsFastai(segments);
    const [sourceId, setSourceId] = useState<string>();
    const source = sources.find((segment) => segment.id === sourceId) || (open ? defaultSource(sources, current) : undefined);
    const url = useResourceMediaUrl(open ? source?.videoResourceId : undefined, "playback");
    const videoRef = useRef<HTMLVideoElement>(null);
    const [timeMs, setTimeMs] = useState(0);
    const [durationMs, setDurationMs] = useState(0);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) setSourceId(undefined);
    }, [open]);
    useEffect(() => {
        setTimeMs(0);
        setDurationMs(0);
    }, [source?.id]);

    const seek = (ms: number) => {
        const video = videoRef.current;
        if (!video) return;
        video.pause();
        video.currentTime = Math.max(0, ms) / 1000;
    };
    const step = (deltaMs: number) => seek((videoRef.current?.currentTime || 0) * 1000 + deltaMs);

    const capture = async () => {
        if (!source?.videoResourceId) return;
        const video = videoRef.current;
        video?.pause();
        const at = Math.round((video?.currentTime || 0) * 1000);
        setSaving(true);
        try {
            const blob = await getMediaBlob(`resource:${source.videoResourceId}`);
            if (!blob) throw new Error("无法读取视频文件，请稍后重试");
            const { frames } = await captureVideoFrames(blob, [at]);
            const frame = frames[0];
            const label = `第${source.index + 1}段 ${formatVideoFrameTime(frame.timeMs)}`;
            const file = new File([frame.blob], `${label.replace(/[:.\s]/g, "-")}.png`, { type: "image/png" });
            const resource = await uploadResourceFile(file, "image", { fileName: file.name });
            await onPick(resource.id, `${label} 截帧`);
            message.success(`已把${label}的画面加入本段参考图`);
            onClose();
        } catch (error) {
            message.error(error instanceof Error ? error.message : "截取画面失败");
        } finally {
            setSaving(false);
        }
    };

    return (
        <AppModal open={open} title="从视频截取一帧作参考图" width="min(880px, calc(100vw - 48px))" centered footer={null} onCancel={() => !saving && onClose()} destroyOnHidden>
            {!sources.length ? (
                <p className="drama-sdx-hint">本集还没有已生成的剧情段视频。</p>
            ) : (
                <div className="drama-frame-picker-fastai">
                    <div className="drama-frame-picker-fastai-head">
                        <span>视频来源</span>
                        <Select
                            size="small"
                            value={source?.id}
                            disabled={saving}
                            style={{ minWidth: 260 }}
                            onChange={setSourceId}
                            options={sources.map((segment) => ({
                                value: segment.id,
                                label: `第 ${segment.index + 1} 段 · ${segment.title || "剧情段"}${segment.id === current.id ? "（本段）" : ""}${segment.videoStatus === "stale" ? " · 已过期" : ""}`,
                            }))}
                        />
                    </div>
                    <div className="drama-frame-picker-fastai-stage">
                        {url ? (
                            <video
                                ref={videoRef}
                                key={url}
                                src={url}
                                controls
                                playsInline
                                preload="auto"
                                onLoadedMetadata={(event) => setDurationMs(Math.round(event.currentTarget.duration * 1000) || 0)}
                                onTimeUpdate={(event) => setTimeMs(Math.round(event.currentTarget.currentTime * 1000))}
                                onSeeked={(event) => setTimeMs(Math.round(event.currentTarget.currentTime * 1000))}
                            />
                        ) : (
                            <span className="drama-sdx-hint">正在读取视频…</span>
                        )}
                    </div>
                    <div className="drama-frame-picker-fastai-foot">
                        <Button size="small" disabled={!url || saving} onClick={() => seek(0)}>
                            第一帧
                        </Button>
                        <Button size="small" disabled={!url || saving} icon={<SkipBack className="size-3.5" />} onClick={() => step(-1000 / 24)} aria-label="后退一帧" title="后退一帧" />
                        <span className="drama-frame-picker-fastai-time">
                            {formatVideoFrameTime(timeMs)}
                            {durationMs ? ` / ${formatVideoFrameTime(durationMs)}` : ""}
                        </span>
                        <Button size="small" disabled={!url || saving} icon={<SkipForward className="size-3.5" />} onClick={() => step(1000 / 24)} aria-label="前进一帧" title="前进一帧" />
                        <Button size="small" disabled={!url || saving || !durationMs} onClick={() => seek(durationMs)}>
                            最后一帧
                        </Button>
                        <Button type="primary" size="small" icon={<Camera className="size-3.5" />} loading={saving} disabled={!url} onClick={() => void capture()}>
                            用当前画面作参考图
                        </Button>
                    </div>
                    <small className="drama-sdx-hint">播放或拖动进度条到想要的画面，暂停后点「用当前画面作参考图」。截图会加入本段附加参考图，排在设定参考之后。</small>
                </div>
            )}
        </AppModal>
    );
}

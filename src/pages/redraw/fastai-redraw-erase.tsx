// fastai: 去成片字幕（P5）：逐镜头检测并擦掉视频里的字幕，结果不合格时保留原视频；擦过的可以换回原视频。
import { Button, Tag } from "antd";

import { eraseRedrawSubtitles, restoreRedrawShotVideo, type RedrawProject, type RedrawShot } from "@/services/api/redraw-fastai";

type ActFn = (fn: () => Promise<RedrawProject | unknown>, done?: string) => Promise<boolean>;

const JOB_LABEL: Record<string, { label: string; color: string }> = {
    queued: { label: "去字幕排队中", color: "processing" },
    done: { label: "已去字幕", color: "success" },
    failed: { label: "去字幕失败", color: "error" },
    restored: { label: "已换回原视频", color: "default" },
};

/** 镜头头部的去字幕按钮、状态和「换回原视频」。 */
export function EraseSubtitleButtons({ project, shot, busy, act }: { project: RedrawProject; shot: RedrawShot; busy: boolean; act: ActFn }) {
    const job = project.creative?.erase?.[shot.id];
    const tag = job ? JOB_LABEL[job.state] : undefined;
    const replaced = job?.state === "done" && !!job.erasedResourceId;
    return (
        <>
            {tag ? (
                <Tag color={tag.color} title={job?.error || job?.note || job?.text}>
                    {job?.state === "done" && !job.erasedResourceId ? "没检测到字幕" : tag.label}
                </Tag>
            ) : null}
            <Button size="small" disabled={busy || !shot.videoResourceId || job?.state === "queued"} onClick={() => void act(() => eraseRedrawSubtitles(project.id, { shotIds: [shot.id] }), "已排队去字幕")}>
                去字幕
            </Button>
            {replaced ? (
                <Button size="small" disabled={busy} onClick={() => void act(() => restoreRedrawShotVideo(project.id, shot.id), "已换回原视频，成片需要重新导出")}>
                    换回原视频
                </Button>
            ) : null}
        </>
    );
}

/** 面板顶部：全部有视频的镜头一起去字幕。 */
export function EraseAllSubtitlesButton({ project, busy, act }: { project: RedrawProject; busy: boolean; act: ActFn }) {
    const count = project.shots.filter((shot) => shot.videoResourceId).length;
    if (!count) return null;
    return (
        <Button size="small" disabled={busy} onClick={() => void act(() => eraseRedrawSubtitles(project.id, {}), `已排队 ${count} 个镜头去字幕`)}>
            全部去字幕
        </Button>
    );
}

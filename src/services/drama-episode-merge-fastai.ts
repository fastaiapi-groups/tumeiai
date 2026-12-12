import { episodeMergePlan, episodeMergeNotice, episodeMergeTitle, type EpisodeMergePlan } from "@/lib/drama/episode-merge-fastai";
import { wholeClip, type CutAsset, type CutClip } from "@/lib/drama/episode-cut";
import { probeMediaUrlDurationMs } from "@/lib/media-metadata";
import { getDramaEpisode } from "@/services/api/drama";
import { cutAssetUrl, importCutFile } from "@/services/drama-cut-media";
import type { CutRenderProgress } from "@/services/drama-cut-render";

export type EpisodeMergeOptions = { episodeIds: string[]; titleCardMs: number | null };

/** fastai: 读取选中各集，补齐时长，按集号顺序生成要追加到当前时间线末尾的片段（可在每集前插黑底字卡）。 */
export async function loadEpisodeMergeClips(projectId: string, options: EpisodeMergeOptions, key: string, ratio: string, signal: AbortSignal, report: (progress: CutRenderProgress) => void) {
    const plans: EpisodeMergePlan[] = [];
    for (const [position, episodeId] of options.episodeIds.entries()) {
        report({ kind: "determinate", label: `正在读取所选剧集 ${position + 1} / ${options.episodeIds.length}…`, percent: Math.floor((position / options.episodeIds.length) * 50) });
        plans.push(episodeMergePlan(await getDramaEpisode(projectId, episodeId, signal)));
    }
    plans.sort((left, right) => left.number - right.number);
    const assets = plans.flatMap((plan) => plan.assets);
    if (!assets.length) throw new Error("所选剧集都没有可用视频。");
    await measureAssets(assets, key, signal, (done, total) => report({ kind: "determinate", label: `正在读取视频时长 ${done} / ${total}…`, percent: 50 + Math.floor((done / Math.max(total, 1)) * 30) }));
    const clips: CutClip[] = [];
    const usable = plans.filter((plan) => plan.source !== "none");
    for (const [position, plan] of usable.entries()) {
        if (options.titleCardMs) {
            report({ kind: "determinate", label: `正在制作第 ${plan.number} 集字卡…`, percent: 80 + Math.floor((position / usable.length) * 20) });
            const { createCutTitleCard } = await import("@/services/drama-cut-render");
            const file = await createCutTitleCard(episodeMergeTitle(plan.number, plan.title, "\n"), options.titleCardMs, ratio, signal);
            signal.throwIfAborted();
            clips.push(wholeClip(await importCutFile(file, key), crypto.randomUUID()));
        }
        for (const asset of plan.assets) clips.push(wholeClip(asset, crypto.randomUUID()));
    }
    return { clips, notice: episodeMergeNotice(plans) };
}

/** 先用浏览器读元数据；读不到时改用本机编码器读文件，与成片编辑器读取本集镜头的顺序一致。 */
async function measureAssets(assets: CutAsset[], key: string, signal: AbortSignal, progress: (done: number, total: number) => void) {
    const pending = assets.filter((asset) => !asset.durationMs);
    const known = new Map<string, number>();
    const failed: string[] = [];
    for (const [position, asset] of pending.entries()) {
        progress(position, pending.length);
        signal.throwIfAborted();
        if (known.has(asset.id)) continue;
        const link = await cutAssetUrl(asset, key);
        try {
            const durationMs = await probeMediaUrlDurationMs(link.url, "video", signal);
            if (durationMs) known.set(asset.id, durationMs);
            else failed.push(asset.id);
        } catch {
            signal.throwIfAborted();
            failed.push(asset.id);
        } finally {
            link.release();
        }
    }
    if (failed.length) {
        const { probeCutFiles } = await import("@/services/drama-cut-render");
        for (const [id, durationMs] of await probeCutFiles([...new Set(failed)], key, signal)) known.set(id, durationMs);
    }
    for (const asset of pending) asset.durationMs = known.get(asset.id)!;
    progress(pending.length, pending.length);
}

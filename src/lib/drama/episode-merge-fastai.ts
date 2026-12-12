import type { DramaEpisodeDetail, DramaEpisodeRow } from "@/services/api/drama";
import type { CutAsset } from "./episode-cut";

/** fastai: 成片编辑器「追加其他集」：一集优先用已保存的成片，没有成片时按分镜顺序取已就绪的段视频。 */
export type EpisodeMergePlan = {
    episodeId: string;
    number: number;
    title: string;
    source: "final" | "segments" | "none";
    assets: CutAsset[];
    /** 按分镜追加时缺视频而跳过的段数。 */
    skippedSegments: number;
    /** 成片已过期（未包含最新分镜）。 */
    staleFinal: boolean;
};

/** 集号加标题；标题就是“第 N 集”时只写一次，避免“第 2 集 · 第 2 集”。 */
export function episodeMergeTitle(number: number, title: string, separator = " · ") {
    const label = `第 ${number} 集`;
    const trimmed = title.trim();
    return !trimmed || trimmed.replace(/\s+/g, "") === label.replace(/\s+/g, "") ? label : `${label}${separator}${trimmed}`;
}

/** 弹窗里的剧集概况：有成片、可按分镜追加，或没有可用视频。 */
export function episodeMergeAvailability(row: Pick<DramaEpisodeRow, "finalResourceId" | "finalStale" | "stats">) {
    if (row.finalResourceId) return { usable: true, label: row.finalStale ? "成片（旧版）" : "成片" };
    const { videoReady, segments } = row.stats;
    if (videoReady > 0) return { usable: true, label: `分镜 ${videoReady}/${segments} 段就绪` };
    return { usable: false, label: "暂无可用视频" };
}

export function episodeMergePlan(detail: DramaEpisodeDetail): EpisodeMergePlan {
    const { episode, segments } = detail;
    const base = { episodeId: episode.id, number: episode.number, title: episode.title, staleFinal: false, skippedSegments: 0 };
    if (episode.finalResourceId) {
        const durationMs = detail.finalDurationMs || (episode.stage === "done" && !episode.finalStale ? episode.durationMs : 0);
        return { ...base, source: "final", staleFinal: episode.finalStale, assets: [{ id: episode.finalResourceId, origin: "episode", name: `第 ${episode.number} 集成片`, durationMs }] };
    }
    const ready = segments.filter((item) => item.videoResourceId && (item.videoStatus === "ready" || item.videoStatus === "stale")).sort((left, right) => left.index - right.index);
    // 不带 segmentIndex：它指向当前集的分镜，跨集素材点「看分镜」会跳错集。
    const assets = ready.map<CutAsset>((item) => ({
        id: item.videoResourceId!,
        origin: "episode",
        name: `第 ${episode.number} 集 · 第 ${item.index + 1} 段 · ${item.title}`,
        posterId: item.tailFrameResourceId,
        durationMs: item.videoDurationMs || 0,
        contentDurationMs: item.videoContentDurationMs,
    }));
    return { ...base, source: assets.length ? "segments" : "none", assets, skippedSegments: segments.length - ready.length };
}

/** 追加完成后的提示：成功几集、跳过哪些集和多少段。 */
export function episodeMergeNotice(plans: EpisodeMergePlan[]) {
    const appended = plans.filter((plan) => plan.source !== "none");
    const parts = [`已追加 ${appended.length} 集到时间线末尾`];
    const empty = plans.filter((plan) => plan.source === "none").map((plan) => `第 ${plan.number} 集`);
    if (empty.length) parts.push(`${empty.join("、")}没有可用视频，已跳过`);
    const skipped = appended.filter((plan) => plan.skippedSegments > 0);
    if (skipped.length) parts.push(`${skipped.map((plan) => `第 ${plan.number} 集跳过 ${plan.skippedSegments} 段未就绪视频`).join("，")}`);
    const stale = appended.filter((plan) => plan.staleFinal).map((plan) => `第 ${plan.number} 集`);
    if (stale.length) parts.push(`${stale.join("、")}沿用旧版成片`);
    return parts.join("；") + "。";
}

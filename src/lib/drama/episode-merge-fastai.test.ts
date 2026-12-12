import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { DramaEpisodeDetail, DramaSegment } from "@/services/api/drama";
import { applyCutEdit, wholeClip } from "./episode-cut";
import { episodeMergeAvailability, episodeMergeNotice, episodeMergePlan, episodeMergeTitle } from "./episode-merge-fastai";

function detail(episode: Partial<DramaEpisodeDetail["episode"]>, segments: Array<Partial<DramaSegment>> = [], finalDurationMs?: number) {
    return {
        episode: { id: "e2", number: 2, title: "重逢", stage: "done", finalStale: false, durationMs: 60_000, ...episode },
        segments: segments as DramaSegment[],
        finalDurationMs,
    } as DramaEpisodeDetail;
}

describe("fastai episode merge", () => {
    test("uses the saved final when an episode has one", () => {
        const plan = episodeMergePlan(detail({ finalResourceId: "final-2" }, [{ index: 0, videoResourceId: "v0", videoStatus: "ready" }], 58_000));
        assert.equal(plan.source, "final");
        assert.deepEqual(plan.assets, [{ id: "final-2", origin: "episode", name: "第 2 集成片", durationMs: 58_000 }]);
    });

    test("leaves duration unknown for a stale final without measured duration", () => {
        const plan = episodeMergePlan(detail({ finalResourceId: "final-2", finalStale: true }));
        assert.equal(plan.assets[0].durationMs, 0);
        assert.equal(plan.staleFinal, true);
    });

    test("falls back to ready storyboard videos in segment order and counts skipped ones", () => {
        const plan = episodeMergePlan(
            detail({}, [
                { index: 2, title: "丙", videoResourceId: "v2", videoStatus: "stale", videoDurationMs: 5_000 },
                { index: 0, title: "甲", videoResourceId: "v0", videoStatus: "ready", videoDurationMs: 4_000 },
                { index: 1, title: "乙", videoStatus: "failed" },
            ]),
        );
        assert.equal(plan.source, "segments");
        assert.equal(plan.skippedSegments, 1);
        assert.deepEqual(
            plan.assets.map((asset) => [asset.id, asset.name, asset.segmentIndex]),
            [
                ["v0", "第 2 集 · 第 1 段 · 甲", undefined],
                ["v2", "第 2 集 · 第 3 段 · 丙", undefined],
            ],
        );
    });

    test("reports empty episodes, skipped segments and stale finals", () => {
        const plans = [
            episodeMergePlan(detail({ id: "e2", number: 2, finalResourceId: "f", finalStale: true })),
            episodeMergePlan(detail({ id: "e3", number: 3 }, [{ index: 0, videoResourceId: "v", videoStatus: "ready" }, { index: 1 }])),
            episodeMergePlan(detail({ id: "e4", number: 4 }, [{ index: 0 }])),
        ];
        assert.equal(episodeMergeNotice(plans), "已追加 2 集到时间线末尾；第 4 集没有可用视频，已跳过；第 3 集跳过 1 段未就绪视频；第 2 集沿用旧版成片。");
    });

    test("labels availability in the picker", () => {
        assert.deepEqual(episodeMergeAvailability({ finalResourceId: "f", finalStale: false, stats: { segments: 3, promptReady: 3, videoReady: 3, videoGenerated: 3, failed: 0 } }), { usable: true, label: "成片" });
        assert.deepEqual(episodeMergeAvailability({ finalStale: false, stats: { segments: 3, promptReady: 3, videoReady: 2, videoGenerated: 2, failed: 0 } }), { usable: true, label: "分镜 2/3 段就绪" });
        assert.equal(episodeMergeAvailability({ finalStale: false, stats: { segments: 3, promptReady: 0, videoReady: 0, videoGenerated: 0, failed: 0 } }).usable, false);
    });

    test("does not repeat the episode number when the title is the same", () => {
        assert.equal(episodeMergeTitle(2, "第 2 集"), "第 2 集");
        assert.equal(episodeMergeTitle(2, "第2集"), "第 2 集");
        assert.equal(episodeMergeTitle(3, "第 1 集"), "第 3 集 · 第 1 集");
        assert.equal(episodeMergeTitle(3, "重逢", "\n"), "第 3 集\n重逢");
    });

    test("appendMany adds all clips in one edit", () => {
        const asset = { id: "a", origin: "episode" as const, name: "a", durationMs: 1_000 };
        const start = { clips: [wholeClip(asset, "c0")], music: null };
        const next = applyCutEdit(start, { type: "appendMany", clips: [wholeClip(asset, "c1"), wholeClip(asset, "c2")] });
        assert.deepEqual(
            next.clips.map((clip) => clip.id),
            ["c0", "c1", "c2"],
        );
        assert.equal(applyCutEdit(start, { type: "appendMany", clips: [] }), start);
    });
});

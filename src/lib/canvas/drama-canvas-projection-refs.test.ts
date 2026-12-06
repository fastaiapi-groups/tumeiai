import assert from "node:assert/strict";
import { test } from "node:test";

import { buildDramaSegmentGroup } from "@/lib/canvas/drama-canvas-projection";
import type { DramaCast, DramaSegment } from "@/services/api/drama";
import { CanvasNodeType } from "@/types/canvas";

function segment(operation: DramaSegment["request"]["operation"], sent: boolean) {
    return {
        id: "seg-1",
        index: 0,
        title: "开场",
        videoPrompt: "正文",
        durationMs: 10000,
        videoSeconds: 0,
        request: {
            operation,
            seconds: 10,
            maxVideoSeconds: 15,
            aspectRatio: "9:16",
            size: "9:16",
            resolution: "480p",
            generateAudio: true,
            firstFramePending: false,
            references: [{ castId: "c1", label: "参考图1", kind: "character", name: "甲", resourceId: "r1", sent }],
            referenceCapacity: sent ? 1 : 0,
            modelMaxImages: sent ? 9 : 0,
            header: sent ? "参考图1：甲" : "资产“甲”未附图",
        },
    } as unknown as DramaSegment;
}

const input = (seg: DramaSegment) => ({
    projectId: "p1",
    episode: { id: "e1", number: 1 },
    segment: seg,
    shots: [],
    castById: new Map([["c1", { id: "c1", name: "甲", kind: "character", imageResourceId: "r1" } as DramaCast]]),
    aspectRatio: "9:16",
    media: { assetIdOf: (id: string) => (id === "r1" ? "a1" : undefined), urlOf: (id: string) => `/api/resources/${id}/file` },
});

test("短剧按文生视频算的段，画布上仍连上设定图并按参考图生视频", () => {
    const group = buildDramaSegmentGroup(input(segment("text_to_video", false)));
    const video = group.nodes.find((n) => n.id === group.videoNodeId)!;
    const image = group.nodes.find((n) => n.type === CanvasNodeType.Image)!;
    assert.equal(video.metadata?.videoEditOperation, "reference_to_video");
    assert.equal(video.metadata?.size, "9:16");
    assert.equal(video.metadata?.vquality, "480p");
    assert.ok(!String(video.metadata?.prompt).includes("未附图"));
    assert.ok(group.connections.some((c) => c.fromNodeId === image.id && c.toNodeId === video.id));
});

test("已按参考图生成的段保持原样", () => {
    const group = buildDramaSegmentGroup(input(segment("reference_to_video", true)));
    const video = group.nodes.find((n) => n.id === group.videoNodeId)!;
    assert.equal(video.metadata?.videoEditOperation, "reference_to_video");
    assert.equal(group.connections.length, 1);
});

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { buildRemakeCanvas, remakeCanvasResources, type RemakeCanvasExport } from "@/lib/canvas/remake-canvas-import";
import { CanvasNodeType } from "@/types/canvas";

const data: RemakeCanvasExport = {
    title: "测试剧",
    aspect_ratio: "9:16",
    story: { logline: "一句话", synopsis: "梗概", genres: ["悬疑"], setting: "现代", visual: "冷色", secrets: ["秘密"], threads: ["伏笔：某物"] },
    characters: [
        { id: "A", name: "甲", role: "主角", appearance: "长发", description: "小传", voice: "", image: { resource_id: "r1", width: 720, height: 1280 } },
        { id: "B", name: "乙", role: "配角", appearance: "短发", description: "", voice: "", image: null },
    ],
    relationships: [{ a: "A", b: "B", a_name: "甲", b_name: "乙", type: "姐妹", description: "", latest: "", a_calls_b: "", b_calls_a: "", secret: false }],
    locations: [{ id: "L", name: "客厅", description: "家中", image: { resource_id: "r2" } }],
    props: [],
    episodes: [{ n: 1, title: "开端", summary: "概要", cliffhanger: "", rows: [{ seconds: 3, plot: "甲走进客厅", dialogue: "甲：你好", shot_size: "中景", camera: "", emotion: "", audio: "", transition: "", characters: ["A", "B"], location: "L" }] }],
    warnings: [],
};

describe("buildRemakeCanvas", () => {
    const assets: Record<string, string> = { r1: "asset-1", r2: "asset-2" };
    const { nodes, connections } = buildRemakeCanvas(data, { assetIdOf: (id) => assets[id] });
    const byTitle = (title: string) => nodes.find((n) => n.title === title)!;

    test("人物带参考图与素材，没图的留空待生成", () => {
        const a = byTitle("人物 · 甲").metadata!;
        assert.deepEqual([a.assetId, a.storageKey, a.status, a.assetCategory], ["asset-1", "resource:r1", "success", "character"]);
        const b = byTitle("人物 · 乙").metadata!;
        assert.deepEqual([b.status, b.prompt], ["idle", "短发"]);
    });

    test("关系卡两端人物各连一条线", () => {
        const rel = byTitle("甲 ↔ 乙");
        const from = connections.filter((c) => c.toNodeId === rel.id).map((c) => c.fromNodeId);
        assert.deepEqual(from.sort(), [byTitle("人物 · 甲").id, byTitle("人物 · 乙").id].sort());
    });

    test("分镜行绑定出镜人物与场景", () => {
        const script = nodes.find((n) => n.type === CanvasNodeType.Script)!;
        const row = script.metadata!.storyboard!.rows[0];
        assert.deepEqual(
            row.assetBindings.map((b) => b.role),
            ["character", "character", "environment"],
        );
        assert.equal(row.assetBindings[2].nodeId, byTitle("场景 · 客厅").id);
        assert.equal(row.dialogue, "甲：你好");
    });

    test("子节点都挂在分组里，只登记有图的资源", () => {
        const frames = new Set(nodes.filter((n) => n.type === CanvasNodeType.Frame).map((n) => n.id));
        assert.ok(nodes.filter((n) => n.type !== CanvasNodeType.Frame).every((n) => n.parentId && frames.has(n.parentId)));
        assert.deepEqual(
            remakeCanvasResources(data).map((r) => r.resourceId),
            ["r1", "r2"],
        );
    });
});

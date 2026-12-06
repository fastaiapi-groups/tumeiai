import { expect, mock, test } from "bun:test";
import { fileURLToPath } from "node:url";

// 图片地址解析会请求后端：只在本子进程里替换为直接返回，避免影响其他测试。
const storagePath = fileURLToPath(new URL("../../src/services/image-storage.ts", import.meta.url));
const real = await import(storagePath);
mock.module(storagePath, () => ({ ...real, resolveImageUrl: async (_key?: string, fallback = "") => fallback }));

const { CreativeAgentController } = await import("../../src/services/creative-agent-controller");
const { initialCreativeState } = await import("../../src/lib/creation/creative-agent-state");
const { creationRuns } = await import("../../src/services/api/creation-runs");
const { applyCanvasOperations } = await import("../../src/lib/canvas/canvas-operation-contract");
const { defaultConfig } = await import("../../src/stores/use-config-store");
const { CanvasNodeType } = await import("../../src/types/canvas");
type CanvasSnapshot = import("../../src/lib/canvas/canvas-operation-contract").CanvasSnapshot;
type CreationRun = import("../../src/services/api/creation-runs").CreationRun;
type GenerationTask = import("../../src/services/api/task-center").GenerationTask;

test("一次返回多张时节点默认用第一张，其余作为批次子节点可换用", async () => {
    const proposal = { id: "p", version: 1, title: "方案", summary: "摘要", markdown: "内容", deliverables: [], workflow: { nodes: [], edges: [], autoRun: false as const }, generationItems: [] };
    const state = { ...initialCreativeState(), proposal, canvasApplied: true, media: [{ ref: "a", nodeId: "a", attempt: 1, submissionId: "a", taskId: "a", status: "queued" as const }] };
    const images = [0, 1, 2, 3].map((index) => ({ storageKey: `resource:mj${index}`, dataUrl: `/mj${index}.png`, width: 1024, height: 1024 }));
    let run: CreationRun = { id: "run", userId: "user", canvasId: "canvas", revision: 1, executionEpoch: 0, executionOwner: "", status: "paused", state: structuredClone(state) as unknown as Record<string, unknown>, approvedProposalVersion: 1, createdAt: "", updatedAt: "" };
    let snapshot: CanvasSnapshot = { projectId: "canvas", title: "canvas", nodes: [{ id: "a", type: CanvasNodeType.Image, title: "a", position: { x: 0, y: 0 }, width: 100, height: 100, metadata: {} }], connections: [], selectedNodeIds: [], viewport: { x: 0, y: 0, k: 1 } };
    const submissions = [{ id: "a", runId: "run", itemKey: "a", requestHash: "hash", taskId: "a", quote: { model: "model", billingMode: "fixed_request", quantity: 1, amountMicrocredits: 1, estimated: false, expiresAt: "2099-01-01", quoteHash: "quote" } }];
    let view: { state: { media: Array<{ status: string }> } } | undefined;
    const api = {
        ...creationRuns,
        get: async () => ({ run: structuredClone(run), submissions: structuredClone(submissions) }),
        claim: async (_id: string, input: { owner: string }) => (run = { ...run, executionEpoch: run.executionEpoch + 1, executionOwner: input.owner }),
        save: async (_id: string, input: { revision: number; status: CreationRun["status"]; state: Record<string, unknown> }) => (run = { ...run, revision: run.revision + 1, state: structuredClone(input.state), status: input.status }),
        release: async () => ({ released: true }),
        canvas: async () => ({ run, canvasId: "canvas" }),
        canvasSnapshot: async () => ({ document: { id: "canvas", title: "canvas", nodes: snapshot.nodes, connections: snapshot.connections, chatSessions: [], activeChatId: null, viewport: snapshot.viewport, createdAt: "", updatedAt: "", directorScenes: [] }, snapshotHash: "hash" }),
        commitCanvas: async () => ({ snapshotHash: "saved" }),
    } as unknown as typeof creationRuns;
    const controller = new CreativeAgentController({
        config: () => defaultConfig,
        canvas: () => ({ canvasId: "canvas", read: () => snapshot, apply: async (ops) => (snapshot = applyCanvasOperations(snapshot, ops)) }),
        onChange: (next) => {
            view = next as never;
        },
        onOpenCanvas: () => undefined,
        api,
        waitTask: async (id) => ({ id, type: "canvas_image", status: "succeeded", prompt: "", attempts: 1, createdAt: "", updatedAt: "", resultJson: JSON.stringify({ images }) }) as GenerationTask,
        ensureAsset: async () => ({ assetId: "asset", created: false, linkedToProject: false }),
    });
    try {
        await controller.load("run");
        await controller.resume();
        const root = snapshot.nodes.find((node) => node.id === "a")!;
        expect(root.metadata?.storageKey).toBe("resource:mj0");
        expect(root.metadata?.isBatchRoot).toBe(true);
        expect(root.metadata?.generationOutputCount).toBe(4);
        expect(root.metadata?.batchChildIds).toHaveLength(4);
        expect(root.metadata?.primaryImageId).toBe(root.metadata?.batchChildIds?.[0]);
        const children = snapshot.nodes.filter((node) => node.metadata?.batchRootId === "a");
        expect(children.map((node) => node.metadata?.storageKey)).toEqual(images.map((image) => image.storageKey));
        expect(view?.state.media[0].status).toBe("ready");
    } finally {
        controller.dispose();
    }
});

import { expect, test } from "bun:test";

import { isNewerVersion, isSnoozed } from "../src/services/fastai-native/client-update-fastai";
import { redrawStagingScope, referencedResourceIds, requiresStaging, retriedTaskId } from "../src/services/fastai-native/staging-fastai";

const a = "a".repeat(32);
const b = "b".repeat(32);
const c = "c".repeat(32);

test("工作台、放大提交里直接写的素材 ID 也能认出来", () => {
    expect(referencedResourceIds({ references: [{ resourceId: a, kind: "image" }], batchId: b })).toEqual([a]);
    expect(referencedResourceIds({ resourceId: a, scale: 2 })).toEqual([a]);
    expect(referencedResourceIds({ resourceIds: [a, b], sampleResourceId: c }).sort()).toEqual([a, b, c]);
    expect(referencedResourceIds({ taskId: a, name: "resourceId" })).toEqual([]);
});

test("内嵌 JSON、存储键和文件地址里的素材 ID", () => {
    expect(referencedResourceIds({ inputJson: JSON.stringify({ resourceId: a }), url: `/api/resources/${b}/file`, key: `resource:${c}` }).sort()).toEqual([a, b, c]);
});

test("需要先传原件的提交接口", () => {
    for (const path of ["/workbench/tasks", "/upscale/tasks", "/tasks", "/tasks/x/retry", "/teams/t/workspace/tasks/x/retry", "/redraw/projects", "/dramas/d/cast/c/voice", "/ark-portraits/groups/g/assets"]) expect(requiresStaging(path)).toBe(true);
    for (const path of ["/assets", "/workbench/tools", "/resources/x"]) expect(requiresStaging(path)).toBe(false);
    expect(retriedTaskId("/teams/t/workspace/tasks/x1/retry")).toBe("x1");
    expect(retriedTaskId("/tasks/x1/execute")).toBe("");
});

test("新版本提醒：按数字比较，同一版本三天内不重复", () => {
    expect(isNewerVersion("0.1.1", "0.1.0")).toBe(true);
    expect(isNewerVersion("0.10.0", "0.9.0")).toBe(true);
    expect(isNewerVersion("0.1.0", "0.1.0")).toBe(false);
    expect(isNewerVersion("latest", "0.1.0")).toBe(false);
    expect(isSnoozed("0.1.1@1000", "0.1.1", 2000)).toBe(true);
    expect(isSnoozed("0.1.1@1000", "0.1.2", 2000)).toBe(false);
    expect(isSnoozed("0.1.1@1000", "0.1.1", 1000 + 3 * 86_400_000)).toBe(false);
    expect(isSnoozed(null, "0.1.1", 0)).toBe(false);
});

test("转绘重跑要整个项目的素材，加工只要成片，改文字不等上传", () => {
    expect(redrawStagingScope("/redraw/projects/p1/run")).toEqual({ projectId: "p1", finalOnly: false });
    expect(redrawStagingScope("/redraw/projects/p1/shots/s1/video/redo")).toEqual({ projectId: "p1", finalOnly: false });
    expect(redrawStagingScope("/redraw/projects/p1/finish")).toEqual({ projectId: "p1", finalOnly: true });
    for (const path of ["/redraw/projects", "/redraw/projects/p1/pause", "/redraw/projects/p1/lines/confirm", "/redraw/projects/p1/assistant"]) expect(redrawStagingScope(path)).toBeNull();
});

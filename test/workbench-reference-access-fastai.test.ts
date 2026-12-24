import { expect, test } from "bun:test";

import { resolveReferenceItems } from "../src/pages/workbench/reference-access-fastai";
import { apiClient, ApiError } from "../src/services/api/request";

const item = (resourceId: string) => ({ resourceId, kind: "image" as const, name: resourceId });

test("素材不存在与网络问题分开提示，网络失败先重试一次", async () => {
    const calls: string[] = [];
    const { available, notice } = await resolveReferenceItems([item("ok"), item("gone"), item("flaky"), item("down")], async (id) => {
        calls.push(id);
        if (id === "gone") throw new ApiError("不存在", { status: 404 });
        if (id === "down" || (id === "flaky" && calls.filter((call) => call === id).length === 1)) throw new ApiError("网络错误");
        return `/${id}`;
    });
    expect(available.map((entry) => entry.previewUrl)).toEqual(["/ok", "/flaky"]);
    expect(calls.filter((call) => call === "gone")).toHaveLength(1);
    expect(notice).toBe("1 个素材已不存在，未添加；网络不稳定，1 个素材没读取到，请稍后再选一次");
});

test("批量读取时后端逐条返回的 404 识别为素材不存在，500 仍算网络问题", async () => {
    const adapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = async (config) => {
        const requested = JSON.parse(String(config.data)) as { resourceId: string }[];
        const items = requested.map(({ resourceId }) => ({ resourceId, error: resourceId.startsWith("a") ? { code: 404, reason: "not_found", msg: "资源不存在或不可访问" } : { code: 500, reason: "resource_access_failed", msg: "资源访问失败" } }));
        return { data: { code: 0, data: { items }, msg: "ok" }, status: 200, statusText: "OK", headers: {}, config };
    };
    try {
        const { available, notice } = await resolveReferenceItems([item("a".repeat(32)), item("b".repeat(32))]);
        expect(available).toEqual([]);
        expect(notice).toBe("1 个素材已不存在，未添加；网络不稳定，1 个素材没读取到，请稍后再选一次");
    } finally {
        apiClient.defaults.adapter = adapter;
    }
});

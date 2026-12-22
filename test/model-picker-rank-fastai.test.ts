import { expect, test } from "bun:test";
import { groupModelsForPicker } from "../src/lib/model-picker-groups";
import { fastaiRelayModelId, fastaiRowNote, fastaiStabilityScore } from "../src/lib/model-picker-rank-fastai";
import { systemChannelModelChannels } from "../src/lib/user-session";
import type { PublicChannelModel, PublicChannelModelAvailability } from "../src/services/api/logical-models";
import { defaultConfig, normalizeConfigSnapshot, selectableModelsByCapability } from "../src/stores/use-config-store";

function usage(sampleCount: number, rate: number | null, recentResults: boolean[] = []): PublicChannelModelAvailability {
    return { rate24h: null, sampleCount24h: 0, recentResults, dataState: "ready", computedAt: "", trend7d: [{ day: "2026-12-20", sampleCount, rate, dataState: rate === null ? "insufficient" : "ready" }] };
}

function model(key: string, extra: Partial<PublicChannelModel> = {}): PublicChannelModel {
    return {
        id: key,
        modelKey: key,
        relayModelId: key,
        displayName: key,
        channelLabel: key,
        icon: "",
        capability: "image",
        protocol: "openai-image",
        available: true,
        pricingMode: "provider",
        priceLabel: "",
        priceTiers: [{ id: "tier", selector: {}, resolution: "*", videoSeconds: 0, billingMode: "fixed_request", unitPriceMicrocredits: 1, inputTokenPriceMicrocredits: 0, outputTokenPriceMicrocredits: 0, cachedTokenPriceMicrocredits: 0 }],
        ...extra,
    };
}

function setup(channels: Record<string, PublicChannelModel[]>) {
    const catalog = Object.entries(channels).map(([id, models]) => ({ id, name: "", displayName: "", models }));
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels: systemChannelModelChannels(catalog) } }).config;
    const options = selectableModelsByCapability(config, "image");
    const rows = (preference?: Parameters<typeof groupModelsForPicker>[2]) => groupModelsForPicker(config, options, preference).map((group) => group.models.flatMap((row) => row.models));
    return { config, rows };
}

test("后台排序优先，排序相同时量大稳定在前，暂无数据在后", () => {
    const { rows } = setup({
        a: [model("gpt-image-2-none"), model("gpt-image-2-flaky", { availability: usage(100, 0.2) }), model("gpt-image-2-steady", { availability: usage(50, 0.98) }), model("gpt-image-2-late", { sortOrder: 3, availability: usage(9999, 1) })],
    });
    expect(rows()).toEqual([["a::gpt-image-2-steady", "a::gpt-image-2-flaky", "a::gpt-image-2-none", "a::gpt-image-2-late"]]);
});

test("没有后台分组顺序时，系列也按量大稳定排", () => {
    const { rows } = setup({ a: [model("gpt-image-2"), model("gpt-image-3", { availability: usage(10, 1) })] });
    expect(rows()).toEqual([["a::gpt-image-3"], ["a::gpt-image-2"]]);
});

test("同一型号只留一行，保留当前选中的或能用的", () => {
    const { rows } = setup({ a: [model("gpt-image-2")], b: [model("gpt-image-2", { availability: usage(10, 1) })] });
    expect(rows()).toEqual([["b::gpt-image-2"]]);
    expect(rows({ current: "a::gpt-image-2" })).toEqual([["a::gpt-image-2"]]);
    expect(rows({ isUsable: (value) => value.startsWith("a::") })).toEqual([["a::gpt-image-2"]]);
});

test("协议、版本名或型号键不同时不合并", () => {
    const { rows } = setup({
        a: [model("gpt-image-2"), model("gpt-image-2-edit", { relayModelId: "gpt-image-2" })],
        b: [model("gpt-image-2", { protocol: "other-image" })],
        c: [model("gpt-image-2", { channelLabel: "优惠" })],
    });
    expect(rows()[0]).toHaveLength(4);
});

test("样本不足的日期用最近结果估算成功率", () => {
    expect(fastaiStabilityScore(usage(4, null, [true, true, true, false]))).toBeCloseTo(4 * 0.75 * 0.75);
    expect(fastaiStabilityScore(undefined)).toBe(0);
});

test("行名显示中转型号 ID，自定义名称作备注", () => {
    const { config } = setup({ a: [model("gpt-image-2", { relayModelId: "relay-id" })] });
    expect(fastaiRelayModelId(config, "a::gpt-image-2")).toBe("relay-id");
    expect(fastaiRowNote("H3 画质增强 · minimax-h3-hq", "minimax-h3-hq")).toBe("H3 画质增强");
    expect(fastaiRowNote("wan-3.0-xl-lite", "wan-3.0-xl-lite")).toBe("");
});

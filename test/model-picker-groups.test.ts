import { expect, test } from "bun:test";
import { groupModelsForPicker, modelChannelLabel, modelPickerRequirements, modelVariantLabel } from "../src/lib/model-picker-groups";
import { prepareBackendGenerationTask } from "../src/services/api/generation-task";
import { groupModelsByDisplayName, modelCompatibilityError, modelGroupReferenceLimits, resolveCompatibleModel } from "../src/lib/model-selection";
import { modelQuoteRequest, priceTiersForCurrentSelection, priceTierSummaryLabel } from "../src/lib/model-pricing";
import { systemChannelModelChannels } from "../src/lib/user-session";
import type { PublicChannelCatalog, PublicChannelModel } from "../src/services/api/logical-models";
import { defaultConfig, normalizeConfigSnapshot, resolveModelRequestConfig, selectableModelsByCapability } from "../src/stores/use-config-store";
import { defaultModelCapabilityConfig } from "../src/lib/model-capabilities";
import { buildGenerationConfig } from "../src/lib/canvas/canvas-project-generation";
import { CanvasNodeType } from "../src/types/canvas";

function model(label = "", price = 300000, modelKey = "seedance-2.0", displayName = modelKey === "seedance-2.0" ? "Seedance 2.0" : modelKey): PublicChannelModel {
    return {
        id: `${modelKey}-${label || "default"}`,
        modelKey,
        displayName,
        channelLabel: label,
        description: label ? `${label}的使用说明` : "",
        icon: "ByteDance",
        capability: "video",
        protocol: "seedance",
        available: true,
        pricingMode: "provider",
        priceLabel: "",
        capabilityConfig: defaultModelCapabilityConfig("seedance", "seedance-2.0"),
        priceTiers: [{ id: "tier", selector: {}, resolution: "*", videoSeconds: 0, billingMode: "per_second", unitPriceMicrocredits: price, inputTokenPriceMicrocredits: 0, outputTokenPriceMicrocredits: 0, cachedTokenPriceMicrocredits: 0 }],
    };
}

function fixture() {
    const channels: PublicChannelCatalog[] = [
        { id: "a", name: "正常渠道", displayName: "正常渠道", models: [model()] },
        { id: "b", name: "渠道 B", displayName: "渠道 B", models: [model("优惠渠道-993")] },
        { id: "c", name: "渠道 C", displayName: "渠道 C", models: [model("特惠渠道-730", 200000)] },
    ];
    return normalizeConfigSnapshot({ config: { ...defaultConfig, channels: systemChannelModelChannels(channels), model: "b::seedance-2.0", videoModel: "b::seedance-2.0" } }).config;
}

test("same model display name groups all channels and preserves their prices", () => {
    const config = fixture();
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "video"));
    expect(groups).toHaveLength(1);
    expect(config.channels.map((channel) => channel.modelCosts![0].description)).toEqual(["", "优惠渠道-993的使用说明", "特惠渠道-730的使用说明"]);
    expect(groups.map((group) => [group.label, group.kind, group.models.map((item) => [item.label, item.models])])).toEqual([
        [
            "Seedance 2.0",
            "product",
            [
                ["标准版", ["a::seedance-2.0"]],
                ["标准版 · 优惠渠道-993", ["b::seedance-2.0"]],
                ["标准版 · 特惠渠道-730", ["c::seedance-2.0"]],
            ],
        ],
    ]);
    expect(config.channels.map((channel) => priceTierSummaryLabel(priceTiersForCurrentSelection(channel.modelCosts![0].logicalPriceTiers!, "video", config)))).toEqual(["0.3 积分/秒", "0.3 积分/秒", "0.2 积分/秒"]);
});

test("grouping uses display name even when model keys differ, without merging channel options", () => {
    const channels = systemChannelModelChannels([
        { id: "mita", name: "秘塔", displayName: "秘塔", models: [model("秘塔（满血渠道）", 90_000, "MiniMax H3", "MiniMax H3")] },
        { id: "other", name: "其他供应商", displayName: "其他供应商", models: [model("秘塔（满血渠道）", 80_000, "minimax-h3-alt", "MiniMax H3")] },
    ]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "video"));
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("MiniMax H3");
    expect(groups[0].models.map((item) => item.models)).toEqual([["mita::MiniMax H3"], ["other::minimax-h3-alt"]]);
    expect(groups[0].models.map((item) => item.label)).toEqual(["秘塔（满血渠道）", "秘塔（满血渠道）"]);
});

test("catalog projection keeps promotional tags scoped to each channel model", () => {
    const channels = systemChannelModelChannels([
        { id: "a", name: "A", displayName: "A", models: [{ ...model("A", 100_000), tags: [{ text: "限时特价", color: "purple" }] }] },
        { id: "b", name: "B", displayName: "B", models: [{ ...model("B", 200_000), tags: [{ text: "官方1折", color: "gold" }] }] },
    ]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    expect(config.channels[0].modelCosts![0].tags).toEqual([{ text: "限时特价", color: "purple" }]);
    expect(config.channels[1].modelCosts![0].tags).toEqual([{ text: "官方1折", color: "gold" }]);
});

test("selection and quote keep the chosen channel even when another channel is cheaper", () => {
    const config = fixture();
    const value = "b::seedance-2.0";
    expect(resolveCompatibleModel(config, value, { capability: "video" })).toBe(value);
    expect(resolveModelRequestConfig(config, value)).toMatchObject({ channelId: "b", model: "seedance-2.0" });
    expect(modelQuoteRequest(config, value, "video")).toMatchObject({ channelId: "b", modelKey: "seedance-2.0" });
    config.channels[1].modelCosts![0].channelLabel = "新展示名";
    expect(modelChannelLabel(config, value)).toBe("新展示名");
    expect(resolveModelRequestConfig(config, value)).toMatchObject({ channelId: "b", model: "seedance-2.0" });
});

function sameChannelVariants() {
    const channels = systemChannelModelChannels([{ id: "comfy", name: "Comfy", displayName: "Comfy", models: [model("高速版", 100_000, "h3-fast", "MiniMax H3"), model("多图一致性", 200_000, "h3-multi", "MiniMax H3")] }]);
    return normalizeConfigSnapshot({ config: { ...defaultConfig, channels, model: "comfy::h3-multi", videoModel: "comfy::h3-multi" } }).config;
}

test("same-channel system variants retain explicit model identity through selection, generation and quote", () => {
    const config = sameChannelVariants();
    const options = selectableModelsByCapability(config, "video");
    const channelGroups = groupModelsForPicker(config, options)[0].models;
    expect(channelGroups).toHaveLength(2);
    expect(channelGroups.map((group) => group.models)).toEqual(options.map((value) => [value]));
    expect(channelGroups.map((group) => group.label)).toEqual(["高速版", "多图一致性"]);
    expect(options.map((value, index) => modelVariantLabel(config, value, index))).toEqual(["高速版", "多图一致性"]);
    expect(groupModelsByDisplayName(config, options).map((group) => group.models)).toEqual(options.map((value) => [value]));
    for (const value of options) {
        expect(resolveCompatibleModel(config, value, { capability: "video" })).toBe(value);
        const generation = buildGenerationConfig(config, { id: "video", type: CanvasNodeType.Video, title: "Video", position: { x: 0, y: 0 }, width: 100, height: 100, metadata: { model: value, generationMode: "video" } }, "video");
        expect(generation.model).toBe(value);
        expect(resolveModelRequestConfig(generation, generation.model)).toMatchObject({ channelId: "comfy", model: value.split("::")[1] });
        expect(modelQuoteRequest(config, value, "video")).toMatchObject({ channelId: "comfy", modelKey: value.split("::")[1] });
    }
});

test("same-channel system variants do not borrow capabilities or reroute incompatible selections", () => {
    const config = sameChannelVariants();
    config.channels[0].modelCosts![0].capabilityConfig!.video!.references.maxImages = 0;
    config.channels[0].modelCosts![1].capabilityConfig!.video!.references.maxImages = 2;
    const requirements = { capability: "video" as const, input: { textCount: 1, imageCount: 1, videoCount: 0, audioCount: 0, characterCount: 0 } };
    expect(modelGroupReferenceLimits(config, "comfy::h3-fast", "video")?.maxImages).toBe(0);
    expect(modelCompatibilityError(config, "comfy::h3-fast", requirements)).not.toBe("");
    expect(resolveCompatibleModel(config, "comfy::h3-fast", requirements)).toBe("comfy::h3-fast");
    expect(resolveCompatibleModel(config, "comfy::h3-multi", requirements)).toBe("comfy::h3-multi");
});

test("reference-only mode can be selected before adding media but submission still requires a supported operation", () => {
    const config = sameChannelVariants();
    const value = "comfy::h3-multi";
    config.channels[0].modelCosts![1].capabilityConfig!.video!.operations = ["reference_to_video"];
    const requirements = { capability: "video" as const, input: { textCount: 1, imageCount: 0, videoCount: 0, audioCount: 0, characterCount: 0 } };
    expect(modelCompatibilityError(config, value, modelPickerRequirements(requirements))).toBe("");
    expect(modelCompatibilityError(config, value, requirements)).toBe("不支持文生视频");
    expect(modelCompatibilityError(config, value, modelPickerRequirements({ ...requirements, input: { ...requirements.input, imageCount: 99 } }))).toContain("最多支持");
});

test("reference-only model keeps one-image reference operation consistent in selection, quote and task", async () => {
    const config = sameChannelVariants();
    const value = "comfy::h3-multi";
    config.model = value;
    const profile = config.channels[0].modelCosts![1].capabilityConfig!.video!;
    profile.operations = ["reference_to_video"];
    profile.defaultOperation = "reference_to_video";
    profile.references.maxImages = 9;
    const requirements = { capability: "video" as const, input: { textCount: 1, imageCount: 1, videoCount: 0, audioCount: 0, characterCount: 0 } };
    expect(modelCompatibilityError(config, value, requirements)).toBe("");
    expect(modelQuoteRequest(config, value, "video", requirements)?.intent.operation).toBe("reference_to_video");
    const task = await prepareBackendGenerationTask({ mode: "video", config, prompt: "Animate reference", referenceImages: [{ id: "ref", name: "ref.png", type: "image/png", url: "https://cdn.example.com/ref.png", storageKey: "resource:ref" }] });
    expect(task.operation).toBe("reference_to_video");
});

test("Seedance variants share their versioned family and remain separate second-level choices", () => {
    const config = fixture();
    const extra = systemChannelModelChannels([
        {
            id: "volc",
            name: "火山引擎",
            displayName: "火山引擎",
            models: [model("Seedance 2 Mini", 300000, "seedance-2-mini", "Seedance 2 Mini"), model("Seedance 2.0 Fast", 300000, "seedance-2-fast", "Seedance 2.0 Fast"), model("Seedance 2.0", 300000, "seedance-2", "Seedance 2.0")],
        },
    ]);
    const groups = groupModelsForPicker({ ...config, channels: extra }, selectableModelsByCapability({ ...config, channels: extra }, "video"));
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("Seedance 2.0");
    expect(groups[0].models.map((group) => [group.label, group.models])).toEqual([
        ["Seedance 2 Mini", ["volc::seedance-2-mini"]],
        ["Seedance 2.0 Fast", ["volc::seedance-2-fast"]],
        ["标准版", ["volc::seedance-2"]],
    ]);
});

test("group metadata is stable across channel reorder and current selection", () => {
    const config = fixture();
    config.channels[1].modelCosts![0].displayName = "不同展示名";
    config.channels[1].modelCosts![0].icon = "Jimeng";
    const options = selectableModelsByCapability(config, "video");
    const first = groupModelsForPicker(config, options).find((group) => group.label === "不同展示名")!;
    const reordered = groupModelsForPicker({ ...config, channels: [...config.channels].reverse(), model: "c::seedance-2.0" }, options).find((group) => group.label === "不同展示名")!;
    expect([reordered.label, reordered.icon]).toEqual([first.label, first.icon]);
    expect(reordered.models[0].models).toEqual(["b::seedance-2.0"]);
});

test("each channel keeps its own capability restrictions", () => {
    const config = fixture();
    config.channels[0].modelCosts![0].capabilityConfig!.video!.references.maxImages = 0;
    config.channels[1].modelCosts![0].capabilityConfig!.video!.references.maxImages = 2;
    config.channels[1].modelCosts![0].capabilityConfig!.video!.operations = ["image_to_video"];
    const requirements = { capability: "video" as const, input: { textCount: 1, imageCount: 1, videoCount: 0, audioCount: 0, characterCount: 0 } };
    expect(modelCompatibilityError(config, "a::seedance-2.0", requirements)).not.toBe("");
    expect(modelCompatibilityError(config, "b::seedance-2.0", requirements)).toBe("");
    expect(groupModelsForPicker(config, selectableModelsByCapability(config, "video"))[0].models).toHaveLength(3);
});

test("managed logical models and personal channels never become system product routes", () => {
    const config = fixture();
    config.channels[1].id = "managed";
    config.channels[1].modelCosts![0].logicalModelId = "logical-test";
    config.channels[2].scope = "user";
    const groups = groupModelsForPicker(config, ["a::seedance-2.0", "managed::seedance-2.0", "c::seedance-2.0"]);
    expect(groups.map((item) => item.kind)).toEqual(["product", "channel", "channel"]);
    expect(groups[0].models).toHaveLength(1);
    expect(groupModelsForPicker(config, [])).toEqual([]);
});

test("new models share 未分类 while explicit groups equal to model IDs remain intact", () => {
    const channels = systemChannelModelChannels([{ id: "upstream", name: "Provider", displayName: "Provider", models: [model("upstream-a", 300000, "a", "未分类"), model("upstream-b", 300000, "b", "未分类"), model("upstream-c", 300000, "c", "c")] }]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "video"));
    expect(groups.map((group) => group.label)).toEqual(["未分类", "c"]);
    // fastai: 同渠道同名型号各占一行
    expect(groups[0].models.map((item) => [item.label, item.models])).toEqual([
        ["upstream-a", ["upstream::a"]],
        ["upstream-b", ["upstream::b"]],
    ]);
    expect(groups[1].models[0].models).toEqual(["upstream::c"]);
});

function h3FamilyFixture() {
    const standard = model("MiniMax H3", 750_000_000, "MiniMax-H3", "MiniMax H3");
    standard.priceTiers![0].billingMode = "fixed_request";
    const mega = model("MegaBYAI", 27_000_000, "minimax-h3", "minimax-h3");
    const u24 = model("H3 U24", 30_000_000, "minimax-h3-u24", "H3 U24");
    const u32 = model("H3 U32", 30_000_000, "minimax-h3-u32", "H3 U32");
    [standard, mega, u24, u32].forEach((item, index) => {
        item.capabilityConfig!.video!.references.maxImages = index === 3 ? 9 : index === 2 ? 4 : 9;
        item.capabilityConfig!.video!.references.maxAudios = index < 2 ? 3 : 0;
    });
    const channels = systemChannelModelChannels([
        { id: "newapi", name: "Internal upstream", displayName: "Platform route", models: [standard, u24, u32] },
        { id: "niuniu", name: "Private upstream", displayName: "Platform route", models: [mega] },
    ]);
    return normalizeConfigSnapshot({ config: { ...defaultConfig, channels, model: "newapi::minimax-h3-u32", videoModel: "newapi::minimax-h3-u32" } }).config;
}

test("H3 aliases, standard, MegaBYAI, U24 and U32 form one family with four independent rows", () => {
    const config = h3FamilyFixture();
    const before = JSON.stringify(config);
    const options = selectableModelsByCapability(config, "video");
    const groups = groupModelsForPicker(config, options);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("MiniMax H3");
    expect(groups[0].models.map((row) => row.label).sort()).toEqual(["H3 标准", "MegaBYAI", "H3 U24", "H3 U32"].sort());
    expect(groups[0].models.every((row) => row.models.length === 1)).toBe(true);
    expect(groups[0].models.flatMap((row) => row.models)).toEqual(options);
    expect(groups[0].models.find((row) => row.models.includes(config.model))?.label).toBe("H3 U32");
    expect(JSON.stringify(groups)).not.toContain("Internal upstream");
    expect(JSON.stringify(groups)).not.toContain("Private upstream");
    expect(JSON.stringify(config)).toBe(before);

    for (const row of groups[0].models) {
        const value = row.models[0];
        expect(resolveCompatibleModel(config, value, { capability: "video" })).toBe(value);
        const [channelId, modelKey] = value.split("::");
        expect(resolveModelRequestConfig(config, value)).toMatchObject({ channelId, model: modelKey });
        expect(modelQuoteRequest(config, value, "video")).toMatchObject({ channelId, modelKey });
    }
    expect(config.channels[0].modelCosts!.map((cost) => [cost.model, cost.billingMode, cost.unitPriceMicrocredits])).toEqual([
        ["MiniMax-H3", "fixed_request", 750_000_000],
        ["minimax-h3-u24", "per_second", 30_000_000],
        ["minimax-h3-u32", "per_second", 30_000_000],
    ]);
    expect(modelGroupReferenceLimits(config, "newapi::minimax-h3-u24", "video")).toMatchObject({ maxImages: 4, maxAudios: 0 });
    expect(modelGroupReferenceLimits(config, "newapi::minimax-h3-u32", "video")).toMatchObject({ maxImages: 9, maxAudios: 0 });
    expect(modelGroupReferenceLimits(config, "niuniu::minimax-h3", "video")).toMatchObject({ maxImages: 9, maxAudios: 3 });
});

test("LTX standard, four-panel and avatar are second-level variants while different versions stay separate", () => {
    const channels = systemChannelModelChannels([
        {
            id: "gpu",
            name: "Internal",
            displayName: "Platform",
            models: [
                model("LTX 2.3", 45_900_000, "ltx-2.3", "LTX 2.3"),
                model("LTX 2.3 四宫格", 1_500_000, "ltx-2.3-grid", "LTX 2.3 四宫格"),
                model("LTX 2.3 电商数字人", 1_500_000, "ltx-2.3-avatar", "LTX 2.3 电商数字人"),
                model("LTX 2.4", 50_000_000, "ltx-2.4", "LTX 2.4"),
                model("Wan 3.0 Video", 1_000_000, "wan-video", "Wan 3.0 Video"),
                model("Wan 3.0 Video Prime", 2_000_000, "wan-prime", "Wan 3.0 Video Prime"),
            ],
        },
    ]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "video"));
    expect(groups.map((group) => group.label)).toEqual(["LTX 2.3", "LTX 2.4", "Wan 3.0"]);
    expect(groups[0].models.map((row) => [row.label, row.models[0]])).toEqual([
        ["标准版", "gpu::ltx-2.3"],
        ["LTX 2.3 四宫格", "gpu::ltx-2.3-grid"],
        ["LTX 2.3 电商数字人", "gpu::ltx-2.3-avatar"],
    ]);
    expect(groups[2].models.map((row) => row.label)).toEqual(["Wan 3.0 Video", "Wan 3.0 Video Prime"]);
});

test("family matching respects model boundaries and explicit unrelated display groups", () => {
    const channels = systemChannelModelChannels([
        {
            id: "video",
            name: "Provider",
            displayName: "Platform",
            models: [model("", 1, "sd-a", "Seedance 2.0"), model("", 1, "sd-b", "Seedance 2.0 Fast Super"), model("", 1, "sd-c", "Seedance 2.5"), model("", 1, "h30", "MiniMax H30"), model("", 1, "custom-h3", "自定义分类")],
        },
    ]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "video"));
    expect(groups.map((group) => [group.label, group.models.length])).toEqual([
        ["Seedance 2.0", 2],
        ["Seedance 2.5", 1],
        ["MiniMax H30", 1],
        ["自定义分类", 1],
    ]);
});

test("family keys and request selections stay stable in the Chinese UI", () => {
    const config = h3FamilyFixture();
    const options = selectableModelsByCapability(config, "video");
    const group = groupModelsForPicker(config, options)[0];
    expect(group.models.flatMap((row) => row.models)).toEqual(expect.arrayContaining(options));
    expect(group.models.map((row) => row.label)).toContain("H3 标准");
    expect(group.scope).toBe("平台服务");
});

test("shared platform labels do not hide LTX modes or Seedance editions", () => {
    const channels = systemChannelModelChannels([
        {
            id: "platform",
            name: "Internal",
            displayName: "Platform",
            models: [
                model("平台服务", 1, "ltx-2.3", "LTX 2.3"),
                model("平台服务", 2, "ltx-grid", "LTX 2.3 四宫格"),
                model("平台服务", 3, "ltx-avatar", "LTX 2.3 电商数字人"),
                model("TumeiAIAPI", 4, "seedance-2.0", "Seedance 2.0"),
                model("TumeiAIAPI", 5, "seedance-fast", "Seedance 2.0 Fast Super"),
                model("TumeiAIAPI", 6, "seedance-m1", "Seedance 2.0 M1"),
            ],
        },
    ]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "video"));
    expect(groups[0].models.map((row) => row.label)).toEqual(["标准版", "LTX 2.3 四宫格", "LTX 2.3 电商数字人"]);
    expect(groups[1].models.map((row) => row.label)).toEqual(["标准版 · TumeiAIAPI", "Seedance 2.0 Fast Super · TumeiAIAPI", "Seedance 2.0 M1 · TumeiAIAPI"]);
});

// fastai: 同步自中转的型号展示名就是型号 ID，系列内版本名显示完整 ID，不精简成去掉系列前缀的片段。
test("fastai: synced variant rows show the full upstream model id", () => {
    const channels = systemChannelModelChannels([
        {
            id: "tm",
            name: "特价视频",
            displayName: "特价视频",
            models: [model("", 1, "seedance-2.5-2", "seedance-2.5-2"), model("", 2, "seedance-2.5-flash-gz-720-item", "seedance-2.5-flash-gz-720-item")],
        },
    ]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "video"));
    expect(groups[0].label).toBe("Seedance 2.5");
    expect(groups[0].models.map((row) => row.label)).toEqual(["seedance-2.5-2", "seedance-2.5-flash-gz-720-item"]);
});

// fastai: 图片型号按「名称-版本号」前段分系列，系列内显示完整型号名。
test("fastai: image models group by their name-version prefix", () => {
    const image = (key: string) => ({ ...model("", 1, key, key), capability: "image" as const });
    const channels = systemChannelModelChannels([
        {
            id: "img",
            name: "画图",
            displayName: "画图",
            models: ["gpt-image-2", "gpt-image-2.5", "gpt-image-2.5-flare", "gpt-image-2.5-sunburst", "gpt-image-2.6-flare", "gpt-image-2.6-sunburst", "gemini-nano-banana-3"].map(image),
        },
    ]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "image"));
    expect(groups.map((group) => [group.label, group.models.map((row) => row.label)])).toEqual([
        ["gpt-image-2", ["gpt-image-2"]],
        ["gpt-image-2.5", ["gpt-image-2.5", "gpt-image-2.5-flare", "gpt-image-2.5-sunburst"]],
        ["gpt-image-2.6", ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"]],
        ["gemini", ["gemini-nano-banana-3"]],
    ]);
});

test("fastai: image models named name-vN share one family across channels", () => {
    const image = (key: string) => ({ ...model("", 1, key, key), capability: "image" as const });
    const channels = systemChannelModelChannels([
        { id: "old", name: "绘图", displayName: "绘图", models: ["midjourney-v8.2", "seedream-5"].map(image) },
        { id: "std", name: "MJ 图片标准", displayName: "MJ 图片标准", models: ["midjourney-v8.2", "midjourney-v7"].map(image) },
    ]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "image"));
    const mj = groups.filter((group) => group.label === "midjourney");
    expect(mj).toHaveLength(1);
    expect(mj[0].models).toHaveLength(3);
    expect(mj[0].models.map((row) => row.label.split(" · ")[0])).toEqual(["midjourney-v8.2", "midjourney-v8.2", "midjourney-v7"]);
    expect(groups.some((group) => group.label === "doubao-seedream")).toBe(true);
});

test("fastai: Gemini and Doubao Seedream image models each share one brand family", () => {
    const image = (key: string) => ({ ...model("", 1, key, key), capability: "image" as const });
    const channels = systemChannelModelChannels([
        {
            id: "img",
            name: "绘图",
            displayName: "绘图",
            models: ["doubao-seedream-5-5", "gemini-3-pro-image-preview", "gemini-3.1-flash-lite-image", "gemini-nano-banana-2.1", "gemini-nano-banana-3", "gpt-image-2.5", "seedream-5-pro"].map(image),
        },
    ]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "image"));
    expect(groups.map((group) => [group.label, group.models.map((row) => row.label)])).toEqual([
        ["doubao-seedream", ["doubao-seedream-5-5", "seedream-5-pro"]],
        ["gemini", ["gemini-3-pro-image-preview", "gemini-3.1-flash-lite-image", "gemini-nano-banana-2.1", "gemini-nano-banana-3"]],
        ["gpt-image-2.5", ["gpt-image-2.5"]],
    ]);
});

test("fastai: text models group by brand across channels", () => {
    const text = (key: string) => ({ ...model("", 1, key, key), capability: "text" as const });
    const channels = systemChannelModelChannels([
        { id: "def", name: "默认", displayName: "默认", models: ["gpt-5.6-luna", "gpt-6-astra"].map(text) },
        { id: "ds", name: "Deepseek", displayName: "Deepseek", models: ["deepseek-v4.1-flash-1017"].map(text) },
        { id: "cheap", name: "特价国模", displayName: "特价国模", models: ["deepseek-v4.1-flash"].map(text) },
        { id: "gem", name: "Gemini稳定", displayName: "Gemini稳定", models: ["gemini-3.8-flash", "gemini-4-neon"].map(text) },
    ]);
    const config = normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config;
    const groups = groupModelsForPicker(config, selectableModelsByCapability(config, "text"));
    const byLabel = Object.fromEntries(groups.map((group) => [group.label, group.models.map((row) => row.label.split(" · ")[0])]));
    expect(byLabel.gpt).toEqual(["gpt-5.6-luna", "gpt-6-astra"]);
    expect(byLabel.deepseek).toEqual(["deepseek-v4.1-flash-1017", "deepseek-v4.1-flash"]);
    expect(byLabel.gemini).toEqual(["gemini-3.8-flash", "gemini-4-neon"]);
});

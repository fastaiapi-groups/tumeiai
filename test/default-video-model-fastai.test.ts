import { expect, test } from "bun:test";
import { fastaiApplyDefaultVideoModel } from "../src/lib/default-video-model-fastai";
import { groupModelsForPicker } from "../src/lib/model-picker-groups";
import { systemChannelModelChannels } from "../src/lib/user-session";
import type { PublicChannelModel } from "../src/services/api/logical-models";
import { defaultConfig, normalizeConfigSnapshot, selectableModelsByCapability, type AiConfig } from "../src/stores/use-config-store";

function model(key: string, extra: Partial<PublicChannelModel> = {}): PublicChannelModel {
    return {
        id: key,
        modelKey: key,
        relayModelId: key,
        displayName: key,
        channelLabel: key,
        icon: "",
        capability: "video",
        protocol: "seedance",
        available: true,
        pricingMode: "provider",
        priceLabel: "",
        priceTiers: [{ id: "tier", selector: {}, resolution: "*", videoSeconds: 0, billingMode: "per_second", unitPriceMicrocredits: 1, inputTokenPriceMicrocredits: 0, outputTokenPriceMicrocredits: 0, cachedTokenPriceMicrocredits: 0 }],
        ...extra,
    };
}

const catalog = [model("seedance-2.6"), model("happywan", { displayName: "happywan" }), model("happywan-seconds", { displayName: "happywan", sortOrder: 9 })];
function configOf(models: PublicChannelModel[], extra: Partial<AiConfig> = {}) {
    const channels = systemChannelModelChannels([{ id: "a", name: "", displayName: "", models }]);
    return normalizeConfigSnapshot({ config: { ...defaultConfig, channels, ...extra } }).config;
}
const setting = { model: "happywan-seconds", revision: "r1" };

test("老用户切换一次，之后自己改选的保留，后台再次保存时重新切换", () => {
    const old = configOf(catalog, { videoModel: "a::seedance-2.6" });
    const switched = fastaiApplyDefaultVideoModel(old, setting, old.videoModel);
    expect(switched.videoModel).toBe("a::happywan-seconds");
    const chosen = { ...switched, videoModel: "a::seedance-2.6" };
    expect(fastaiApplyDefaultVideoModel(chosen, setting, chosen.videoModel).videoModel).toBe("a::seedance-2.6");
    expect(fastaiApplyDefaultVideoModel(chosen, { ...setting, revision: "r2" }, chosen.videoModel).videoModel).toBe("a::happywan-seconds");
    // 规范化（刷新页面、写回本地存储）不能丢掉已应用标记
    expect(normalizeConfigSnapshot({ config: chosen }).config.fastaiDefaultVideoRevision).toBe("r1");
});

test("原选择下架时改用默认模型", () => {
    const config = configOf(catalog, { videoModel: "a::seedance-2.6", fastaiDefaultVideoRevision: "r1" });
    expect(fastaiApplyDefaultVideoModel(config, setting, "a::removed").videoModel).toBe("a::happywan-seconds");
});

test("账号用不了默认模型或后台不指定时不改选择，也不记版本", () => {
    const config = configOf([model("seedance-2.6"), model("wan-3.0")], { videoModel: "a::wan-3.0" });
    for (const value of [setting, { model: "", revision: "r3" }]) {
        const next = fastaiApplyDefaultVideoModel(config, value, config.videoModel);
        expect([next.videoModel, next.fastaiDefaultVideoRevision]).toEqual(["a::wan-3.0", undefined]);
    }
});

test("默认模型和所在分组排第一，优先于后台目录排序和组内排序", () => {
    const base = { ...configOf(catalog), displayGroupOrder: ["Seedance 2.6", "happywan"] };
    const first = (config: AiConfig) => groupModelsForPicker(config, selectableModelsByCapability(config, "video"))[0].models[0].models[0];
    expect(first(base)).toBe("a::seedance-2.6");
    expect(first({ ...base, fastaiDefaultVideoModel: "HappyWan-Seconds" })).toBe("a::happywan-seconds");
});

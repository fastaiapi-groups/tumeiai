import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fastaiBundledLogos } from "../src/lib/model-logo-bundled-fastai";
import { fastaiGroupLabel, fastaiLogoAlias, fastaiModelIcon, fastaiOwnModelIcon } from "../src/lib/model-picker-brand-fastai";
import { groupModelsForPicker } from "../src/lib/model-picker-groups";
import { systemChannelModelChannels } from "../src/lib/user-session";
import type { PublicChannelModel } from "../src/services/api/logical-models";
import { defaultConfig, normalizeConfigSnapshot, selectableModelsByCapability } from "../src/stores/use-config-store";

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

function groupsOf(models: PublicChannelModel[], order: string[] = []) {
    const channels = systemChannelModelChannels([{ id: "a", name: "", displayName: "", models }]);
    const config = { ...normalizeConfigSnapshot({ config: { ...defaultConfig, channels } }).config, displayGroupOrder: order };
    return groupModelsForPicker(config, selectableModelsByCapability(config, "video"));
}

const busy = { rate24h: 1, sampleCount24h: 100, recentResults: [], dataState: "ready" as const, computedAt: "", trend7d: [{ day: "2026-12-20", sampleCount: 100, rate: 1, dataState: "ready" as const }] };

test("缺 Logo 的分组按型号名补，已配置的不覆盖", () => {
    const groups = groupsOf([model("happywan"), model("seedance-2.6"), model("muse-video-2.0"), model("tuling-upscale", { icon: "CherryStudio" }), model("mystery")]);
    expect(Object.fromEntries(groups.map((group) => [group.label, group.icon]))).toEqual({ HappyWan: "AlibabaCloud", "Seedance 2.6": "ByteDance", "Muse Video 2.0": "Meta", 图灵高清放大: "TuringAI", mystery: "" });
});

test("补的 Logo 在图标库里都存在", () => {
    for (const name of ["seedance-2.5", "happywan", "minimax-h3", "muse-image-2.0", "gemini-4", "gpt-6", "deepseek-v4", "midjourney-v7", "grok-1", "suno-v6"]) {
        const icon = fastaiModelIcon(name);
        expect(["Mono", "Color"].some((variant) => existsSync(resolve(import.meta.dir, `../node_modules/@lobehub/icons/es/${icon}/components/${variant}.js`)))).toBe(true);
    }
});

test("按型号名补的 Logo 都已打包，不依赖按需下载；图标库没有的 Wan 换成阿里云", () => {
    for (const name of ["seedance-2.5", "happywan", "minimax-h3", "muse-image-2.0", "gemini-4", "gpt-6", "deepseek-v4", "midjourney-v7", "grok-1", "suno-v6"]) expect(Object.keys(fastaiBundledLogos)).toContain(fastaiModelIcon(name));
    expect(["Wan", " wan ", "Minimax", "", undefined].map(fastaiLogoAlias)).toEqual(["AlibabaCloud", "AlibabaCloud", "Minimax", "", undefined]);
});

test("自研型号用自有 Logo，且已打包", () => {
    expect(["tuling-upscale", "tuling-listen", "happywan"].map(fastaiOwnModelIcon)).toEqual(["TuringAI", "TuringAI", ""]);
    expect(Object.keys(fastaiBundledLogos)).toContain("TuringAI");
    // ModelLogo 把组件存进 state，普通函数会被 setState 直接执行，页面随之崩溃
    expect(Object.entries(fastaiBundledLogos).filter(([, logo]) => typeof logo === "function")).toEqual([]);
});

test("分组名规范化只处理小写型号 ID，后台分组顺序按原名匹配", () => {
    expect(["gpt-image-2.5", "doubao-tts-2.0", "gpt-4o-mini-tts", "Muse 视频", "未分类"].map(fastaiGroupLabel)).toEqual(["GPT Image 2.5", "豆包 TTS 2.0", "GPT 4o Mini TTS", "Muse 视频", "未分类"]);
    expect(groupsOf([model("happywan", { availability: busy }), model("tuling-upscale")], ["tuling-upscale", "happywan"]).map((group) => group.label)).toEqual(["图灵高清放大", "HappyWan"]);
});

import { afterEach, expect, test } from "bun:test";
import { createInstance } from "i18next";

import { bindSiteBrand } from "../src/i18n/site-brand-fastai";
import { customSiteBrand, siteBrandText, siteBrandValue } from "../src/lib/site-brand-fastai";
import { PLATFORM_BRAND_ZH } from "../src/lib/platform-brand";
import { costText } from "../src/pages/remake/remake-shared";
import { brandStudioLabel, normalizePublicAppearance, useAppearanceStore } from "../src/stores/use-appearance-store";

const original = useAppearanceStore.getState();
afterEach(() => useAppearanceStore.setState({ appearance: original.appearance, resolved: original.resolved }));

const custom = () => normalizePublicAppearance({ customBrand: true, brandName: "天星漫剧", seoTitle: "天星漫剧", seoDescription: "天星创作", footerCopyright: "© 天星漫剧", logoUrl: "https://cdn.example.test/a.png", logoConfigured: true });

test("独立品牌域名保留后端返回的品牌，平台域名仍用平台品牌", () => {
    const appearance = custom();
    expect([appearance.brandName, appearance.seoTitle, appearance.footerCopyright]).toEqual(["天星漫剧", "天星漫剧", "© 天星漫剧"]);
    expect(brandStudioLabel(appearance)).toBe("天星漫剧");
    expect(appearance.darkLogoUrl).toBe("https://cdn.example.test/a.png");
    expect(customSiteBrand(appearance)).toBe("天星漫剧");
    expect(normalizePublicAppearance({ brandName: "天星漫剧" }).brandName).toBe(PLATFORM_BRAND_ZH);
});

test("词条里的平台名随外观换成站名，刷新后可再次替换", () => {
    const i18n = createInstance();
    void i18n.init({ lng: "zh-CN", initAsync: false, resources: { "zh-CN": { translation: { a: { b: `欢迎来到${PLATFORM_BRAND_ZH}` } } } } });
    const stop = bindSiteBrand(i18n);
    expect(i18n.t("a.b")).toBe(`欢迎来到${PLATFORM_BRAND_ZH}`);
    useAppearanceStore.getState().setAppearance(custom());
    expect(i18n.t("a.b")).toBe("欢迎来到天星漫剧");
    useAppearanceStore.getState().setAppearance({ ...custom(), brandName: "新站名" });
    expect(i18n.t("a.b")).toBe("欢迎来到新站名");
    expect(siteBrandText("TumeiAI 助手")).toBe("新站名 助手");
    expect(siteBrandValue({ skills: [{ author: "图灵AI", version: 2, tag: null }] })).toEqual({ skills: [{ author: "新站名", version: 2, tag: null }] });
    stop();
});

test("美元参考价不给普通用户看", () => {
    expect(costText(1.5, "上次花了 ", "。")).toBe("");
});

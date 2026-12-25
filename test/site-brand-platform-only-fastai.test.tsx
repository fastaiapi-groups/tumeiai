import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";

// 静态渲染时 zustand 只返回初始状态，测不出外观切换，这里用真实 DOM 渲染。
const dom = new Window({ url: "https://shop.example.test/" });
dom.document.head.innerHTML = '<meta name="site-brand" content="custom" /><meta property="og:site_name" content="天星漫剧" /><link rel="icon" href="https://cdn.example.test/a.ico" />';
const globals = new Map<string, PropertyDescriptor | undefined>();
for (const [key, value] of Object.entries({
    window: dom,
    document: dom.document,
    navigator: dom.navigator,
    location: dom.location,
    HTMLElement: dom.HTMLElement,
    HTMLAnchorElement: dom.HTMLAnchorElement,
    HTMLIFrameElement: dom.HTMLIFrameElement,
    Element: dom.Element,
    Node: dom.Node,
    Event: dom.Event,
    IS_REACT_ACT_ENVIRONMENT: true,
})) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
}
const { act } = await import("react");
(globalThis as Record<string, unknown>).__APP_VERSION__ ??= "v-test";
const { createRoot } = await import("react-dom/client");
const { MemoryRouter, Route, Routes } = await import("react-router");
const { PlatformOnly } = await import("../src/fastai-routes");
const { FastaiPartnerMenuLink } = await import("../src/components/layout/fastai-partner-menu-link");
const { AppChangelogButton } = await import("../src/components/layout/app-changelog-modal");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { default: FastaiStorageSettingsPage } = await import("../src/pages/fastai-storage-settings/fastai-storage-settings-page");
const { customBrandFromDocument } = await import("../src/lib/site-brand-bootstrap-fastai");
const { normalizePublicAppearance, useAppearanceStore } = await import("../src/stores/use-appearance-store");

const original = useAppearanceStore.getState();

afterAll(async () => {
    useAppearanceStore.setState({ appearance: original.appearance, resolved: original.resolved });
    for (const [key, descriptor] of globals) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
    }
    await dom.happyDOM.close();
});

async function renderedText(state: Partial<ReturnType<typeof useAppearanceStore.getState>>) {
    useAppearanceStore.setState(state);
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () =>
        root.render(
            <MemoryRouter initialEntries={["/prod"]}>
                <FastaiPartnerMenuLink onNavigate={() => undefined} />
                <AppChangelogButton showLabel label="更新日志" />
                <Routes>
                    <Route path="/" element={<p>首页</p>} />
                    <Route path="/prod" element={<PlatformOnly>平台产品页</PlatformOnly>} />
                </Routes>
            </MemoryRouter>,
        ),
    );
    const text = host.textContent || "";
    await act(async () => root.unmount());
    return text;
}

test("平台自营页面和合作伙伴入口只在平台域名出现", async () => {
    const platform = normalizePublicAppearance({});
    expect(await renderedText({ appearance: platform, resolved: false })).not.toContain("平台产品页");
    expect(await renderedText({ appearance: platform, resolved: true })).toBe("合作伙伴中心更新日志平台产品页");
    expect(await renderedText({ appearance: normalizePublicAppearance({ customBrand: true, brandName: "天星漫剧" }), resolved: true })).toBe("首页");
});

test("外观接口不可用时按首页标记显示站点自己的品牌", () => {
    const appearance = customBrandFromDocument(normalizePublicAppearance({}));
    expect(appearance?.customBrand).toBe(true);
    expect([appearance?.brandName, appearance?.logoUrl, appearance?.seoTitle]).toEqual(["天星漫剧", "https://cdn.example.test/a.ico", "天星漫剧"]);
    expect(JSON.stringify([appearance?.brandName, appearance?.footerCopyright, appearance?.canvas?.agentName])).not.toContain("图灵");
});

test("存储设置页在独立品牌域名不提平台客户端", async () => {
    const pageText = async (customBrand: boolean) => {
        useAppearanceStore.setState({ appearance: normalizePublicAppearance(customBrand ? { customBrand, brandName: "天星漫剧" } : {}), resolved: true });
        const host = document.createElement("div");
        const root = createRoot(host);
        await act(async () =>
            root.render(
                <QueryClientProvider client={new QueryClient()}>
                    <FastaiStorageSettingsPage />
                </QueryClientProvider>,
            ),
        );
        const text = host.textContent || "";
        await act(async () => root.unmount());
        return text;
    };
    expect(await pageText(false)).toContain("桌面客户端");
    const custom = await pageText(true);
    expect(custom).not.toContain("图灵");
    expect(custom).toContain("保存在云端");
});

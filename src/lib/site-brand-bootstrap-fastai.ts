// fastai: 首页 HTML 由后端写入站点标记。外观接口还没返回或请求失败时，独立品牌域名按标记显示，不先闪出平台品牌。
import type { PublicAppearance } from "@/services/api/appearance";

const meta = (key: string) => (typeof document === "undefined" ? "" : document.querySelector<HTMLMetaElement>(`meta[name="${key}"], meta[property="${key}"]`)?.content?.trim() || "");

export function customBrandFromDocument(base: PublicAppearance): PublicAppearance | undefined {
    if (meta("site-brand") !== "custom") return undefined;
    const brandName = meta("og:site_name") || window.location.hostname;
    const icon = document.querySelector<HTMLLinkElement>('link[rel~="icon"]')?.getAttribute("href") || "/site-icon.svg";
    return {
        ...base,
        customBrand: true,
        brandName,
        brandSlug: "studio",
        logoUrl: icon,
        darkLogoUrl: icon,
        logoConfigured: true,
        darkLogoConfigured: true,
        seoTitle: meta("og:title") || brandName,
        seoDescription: meta("description"),
        footerCopyright: `© ${new Date().getFullYear()} ${brandName}`,
        canvas: base.canvas ? { ...base.canvas, agentName: "创作助手" } : undefined,
    };
}

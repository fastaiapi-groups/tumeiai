// fastai：官网下载页——每条产品线展示一个客户端：默认是平台的，代理域名或代理参数（?product= / ?agent=）命中时是代理的。游客可访问。
import { useQuery } from "@tanstack/react-query";
import { Apple, ChevronRight, Download, FileCheck, LogIn, MonitorDown, MonitorSmartphone, PackageOpen, ShieldCheck } from "lucide-react";
import { useEffect, type CSSProperties } from "react";
import { Link, useLocation, useSearchParams } from "react-router";

import { PublicSiteLayout } from "@/pages/public-site/public-site-layout";
import { clientAssetHref, clientAssetLabel, formatClientBytes, getClientUpdatesCatalog, type CatalogProduct, type CatalogProductLine, type ClientAsset } from "@/services/api/fastai-client-updates";
import { useAppearanceStore } from "@/stores/use-appearance-store";

import "./fastai-site.css";
import "./fastai-site-downloads.css";

type VisitorOS = "windows" | "macos" | "other";

function detectOS(): VisitorOS {
    if (typeof navigator === "undefined") return "other";
    const ua = navigator.userAgent;
    if (/iPhone|iPad|Android/i.test(ua)) return "other";
    if (/Windows/i.test(ua)) return "windows";
    if (/Macintosh|Mac OS X/i.test(ua)) return "macos";
    return "other";
}

const OS_LABEL: Record<VisitorOS, string> = { windows: "Windows", macos: "macOS", other: "" };

// 浏览器无法可靠区分 Apple 芯片与 Intel，macOS 优先推荐通用版，其次 Apple 芯片版。
const RECOMMENDED: Record<VisitorOS, string[]> = {
    windows: ["windows/x64"],
    macos: ["macos/universal", "macos/arm64", "macos/x64"],
    other: [],
};

function recommendedAsset(assets: ClientAsset[], os: VisitorOS) {
    for (const target of RECOMMENDED[os]) {
        const found = assets.find((asset) => `${asset.platform}/${asset.arch}` === target);
        if (found) return found;
    }
    return null;
}

// 每个产品一组固定色相，图标与插画同色系；只用于装饰，不承载状态。
function productHue(id: string) {
    let hash = 0;
    for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    return [168, 200, 256, 284, 24, 140][hash % 6];
}

export default function FastaiSiteDownloadsPage() {
    const [searchParams] = useSearchParams();
    const query = { product: searchParams.get("product")?.trim() ?? "", agent: searchParams.get("agent")?.trim() ?? "", host: typeof window === "undefined" ? "" : window.location.hostname };
    const catalog = useQuery({ queryKey: ["fastai-site", "catalog", query.product, query.agent, query.host], queryFn: () => getClientUpdatesCatalog(query), staleTime: 60_000 });
    const lines = (catalog.data?.productLines ?? []).filter((line) => line.products.length);
    const os = detectOS();
    const { hash } = useLocation();
    const loaded = Boolean(catalog.data);
    // 页面在自己的滚动容器里，带锚点进入（如 /download#product-turing-desktop）时数据到了再滚过去。
    useEffect(() => {
        if (!loaded || !hash) return;
        const target = document.getElementById(decodeURIComponent(hash.slice(1)));
        target?.scrollIntoView({ block: "start" });
    }, [loaded, hash]);

    const hero = (
        <section className="fastai-banner fastai-dl-banner" aria-labelledby="fastai-dl-heading">
            <div className="fastai-banner-inner">
                <span className="fastai-banner-eyebrow">
                    <MonitorDown className="size-3.5" aria-hidden />
                    官方客户端
                </span>
                <h1 id="fastai-dl-heading">下载客户端</h1>
                <p className="fastai-banner-lead">选择你要用的客户端，下载对应系统的安装包。安装包由官网直接提供，可用 SHA-256 校验完整性。</p>
                {os !== "other" ? (
                    <p className="fastai-dl-os">
                        <span className="fastai-dl-os-dot" aria-hidden />
                        已识别你的设备为 {OS_LABEL[os]}，下面优先推荐对应版本
                    </p>
                ) : (
                    <p className="fastai-dl-os">客户端需要在 Windows 或 macOS 电脑上安装</p>
                )}
                {lines.length > 1 ? (
                    <nav className="fastai-dl-jump" aria-label="客户端列表">
                        {lines.map((line) => (
                            <a key={line.id} href={`#product-${line.products[0].productId}`}>
                                {line.products[0].name}
                                {line.products[0].current ? <small>v{line.products[0].current.version}</small> : null}
                                <ChevronRight className="size-3.5" aria-hidden />
                            </a>
                        ))}
                    </nav>
                ) : null}
            </div>
        </section>
    );

    return (
        <PublicSiteLayout title="下载客户端" hero={hero}>
            {catalog.isPending ? (
                <div className="fastai-dl-list" aria-label="正在获取最新版本">
                    <div className="fastai-dl-skeleton" />
                    <div className="fastai-dl-skeleton" />
                </div>
            ) : null}
            {catalog.error ? <p className="public-site-empty fastai-dl-state">暂时无法读取版本信息，请稍后刷新重试。</p> : null}
            {catalog.data && !lines.length ? <p className="public-site-empty fastai-dl-state">安装包准备中，正式版本发布后会在这里显示。</p> : null}
            <div className="fastai-dl-list">
                {lines.map((line) => (
                    <DownloadCard key={line.id} line={line} product={line.products[0]} os={os} />
                ))}
            </div>

            <section className="fastai-dl-guide" aria-labelledby="fastai-dl-steps">
                <h2 id="fastai-dl-steps">三步完成安装</h2>
                <ol className="fastai-dl-steps">
                    <li>
                        <span className="fastai-dl-step-icon" aria-hidden>
                            <Download className="size-4" />
                        </span>
                        <strong>下载安装包</strong>
                        <span>按电脑系统选择安装包，页面已推荐当前设备的版本。Apple 芯片和 Intel 芯片的 Mac 要选对应版本。</span>
                    </li>
                    <li>
                        <span className="fastai-dl-step-icon" aria-hidden>
                            <PackageOpen className="size-4" />
                        </span>
                        <strong>安装并打开</strong>
                        <span>Windows 双击安装，如出现「已保护你的电脑」，点「更多信息 › 仍要运行」；macOS 把应用拖进「应用程序」，首次打开如有提示，在「系统设置 › 隐私与安全性」中点「仍要打开」。</span>
                    </li>
                    <li>
                        <span className="fastai-dl-step-icon" aria-hidden>
                            <LogIn className="size-4" />
                        </span>
                        <strong>登录或激活</strong>
                        <span>按客户端提示登录账号或输入卡密激活，之后即可开始创作。</span>
                    </li>
                </ol>
                <p className="fastai-dl-help">
                    安装遇到问题？查看 <Link to="/help/downloads">下载与安装说明</Link> 或 <Link to="/help/faq">常见问题</Link>。
                </p>
            </section>
        </PublicSiteLayout>
    );
}

function PlatformIcon({ asset }: { asset: ClientAsset }) {
    return asset.platform === "macos" ? <Apple className="size-4" aria-hidden /> : <MonitorSmartphone className="size-4" aria-hidden />;
}

function ProductMark({ product, size }: { product: CatalogProduct; size: "sm" | "lg" }) {
    const appearance = useAppearanceStore((state) => state.appearance);
    // 平台自营的图灵设计桌面端直接用站点 logo，其余产品用名称首字。
    const useLogo = product.productId === "turing-desktop" && appearance.logoUrl;
    return (
        <span className={`fastai-dl-mark is-${size}`} aria-hidden>
            {useLogo ? <img src={appearance.logoUrl} alt="" /> : (Array.from(product.name)[0] ?? "客")}
        </span>
    );
}

function DownloadCard({ line, product, os }: { line: CatalogProductLine; product: CatalogProduct; os: VisitorOS }) {
    const current = product.current;
    const assets = (product.installer?.assets ?? []).filter((asset) => asset.platform !== "renderer");
    const primary = recommendedAsset(assets, os) ?? null;
    const others = assets.filter((asset) => asset !== primary);
    const published = current?.published_at ? new Date(current.published_at) : null;
    const date = published && !Number.isNaN(published.getTime()) ? published.toLocaleDateString("zh-CN") : "";
    const platforms = Array.from(new Set(assets.map((asset) => (asset.platform === "windows" ? "Windows" : asset.platform === "macos" ? "macOS" : clientAssetLabel(asset)))));
    const style = { "--dl-hue": productHue(product.productId) } as CSSProperties;

    return (
        <article className="fastai-dl-card" id={`product-${product.productId}`} aria-labelledby={`fastai-dl-${product.productId}`} style={style}>
            <div className="fastai-dl-body">
                <div className="fastai-dl-head">
                    <ProductMark product={product} size="sm" />
                    <div>
                        <span className="fastai-dl-line">{line.name}</span>
                        <div className="fastai-dl-title">
                            <h2 id={`fastai-dl-${product.productId}`}>{product.name}</h2>
                            {current ? <span className="fastai-dl-version">v{current.version}</span> : null}
                        </div>
                    </div>
                </div>
                {product.description ? <p className="fastai-dl-desc">{product.description}</p> : null}
                <p className="fastai-dl-meta">
                    {current ? `稳定版${date ? ` · ${date} 发布` : ""}` : "正式版本即将发布"}
                    {platforms.length ? <span> · 支持 {platforms.join("、")}</span> : null}
                </p>

                {assets.length && os === "other" ? <p className="fastai-dl-note">这是电脑客户端，请在 Windows 或 macOS 电脑上下载安装。</p> : null}
                {assets.length ? (
                    <div className="fastai-dl-actions">
                        {primary ? (
                            <a className="fastai-dl-cta" href={clientAssetHref(primary)} download>
                                <Download className="size-5" aria-hidden />
                                <span>
                                    <strong>下载 {clientAssetLabel(primary)}</strong>
                                    <small>推荐当前设备{primary.size_bytes ? ` · ${formatClientBytes(primary.size_bytes)}` : ""}</small>
                                </span>
                            </a>
                        ) : null}
                        {others.length ? (
                            <div className="fastai-dl-others" role="group" aria-label={primary ? "其他平台" : "选择平台"}>
                                {others.map((asset) => (
                                    <a key={`${asset.platform}-${asset.arch}-${asset.sha256}`} className="fastai-dl-platform" href={clientAssetHref(asset)} download>
                                        <PlatformIcon asset={asset} />
                                        <span>{clientAssetLabel(asset)}</span>
                                        {asset.size_bytes ? <small>{formatClientBytes(asset.size_bytes)}</small> : null}
                                    </a>
                                ))}
                            </div>
                        ) : null}
                    </div>
                ) : (
                    <p className="fastai-dl-note">安装包准备中，发布后会在这里出现下载按钮。</p>
                )}

                {current?.notes || assets.length ? (
                    <div className="fastai-dl-details">
                        {current?.notes ? (
                            <details>
                                <summary>v{current.version} 更新说明</summary>
                                <p className="fastai-dl-notes">{current.notes}</p>
                            </details>
                        ) : null}
                        {assets.length ? (
                            <details>
                                <summary>
                                    <FileCheck className="size-3.5" aria-hidden />
                                    校验文件完整性（SHA-256）
                                </summary>
                                <ul className="fastai-dl-hashes">
                                    {assets.map((asset) => (
                                        <li key={asset.sha256}>
                                            <span>{asset.name}</span>
                                            <code>{asset.sha256}</code>
                                        </li>
                                    ))}
                                </ul>
                            </details>
                        ) : null}
                    </div>
                ) : null}
            </div>

            <div className="fastai-dl-visual" aria-hidden>
                <div className="fastai-dl-window">
                    <div className="fastai-dl-window-bar">
                        <i />
                        <i />
                        <i />
                        <span>{product.name}</span>
                    </div>
                    <div className="fastai-dl-window-body">
                        <div className="fastai-dl-window-side">
                            <b />
                            <b />
                            <b />
                            <b />
                        </div>
                        <div className="fastai-dl-window-grid">
                            <b />
                            <b />
                            <b />
                            <b />
                            <b />
                            <b />
                        </div>
                    </div>
                    <ProductMark product={product} size="lg" />
                </div>
                <ul className="fastai-dl-perks">
                    <li>
                        <ShieldCheck className="size-3.5" />
                        官网直供安装包
                    </li>
                    <li>
                        <FileCheck className="size-3.5" />
                        SHA-256 可校验
                    </li>
                </ul>
            </div>
        </article>
    );
}

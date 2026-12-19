// fastai：官网下载页——每条产品线展示一个客户端：默认是平台的，代理域名或代理参数（?product= / ?agent=）命中时是代理的。游客可访问。
import { useQuery } from "@tanstack/react-query";
import { Download, Laptop, Monitor, RefreshCw, ShieldCheck } from "lucide-react";
import { Link, useSearchParams } from "react-router";

import { PublicSiteLayout } from "@/pages/public-site/public-site-layout";
import { clientAssetHref, clientAssetLabel, formatClientBytes, getClientUpdatesCatalog, type CatalogProduct, type CatalogProductLine, type ClientAsset } from "@/services/api/fastai-client-updates";

import "./fastai-site.css";

type VisitorOS = "windows" | "macos" | "other";

function detectOS(): VisitorOS {
    if (typeof navigator === "undefined") return "other";
    const ua = navigator.userAgent;
    if (/iPhone|iPad|Android/i.test(ua)) return "other";
    if (/Windows/i.test(ua)) return "windows";
    if (/Macintosh|Mac OS X/i.test(ua)) return "macos";
    return "other";
}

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

export default function FastaiSiteDownloadsPage() {
    const [searchParams] = useSearchParams();
    const query = { product: searchParams.get("product")?.trim() ?? "", agent: searchParams.get("agent")?.trim() ?? "", host: typeof window === "undefined" ? "" : window.location.hostname };
    const catalog = useQuery({ queryKey: ["fastai-site", "catalog", query.product, query.agent, query.host], queryFn: () => getClientUpdatesCatalog(query), staleTime: 60_000 });
    const lines = (catalog.data?.productLines ?? []).filter((line) => line.products.length);
    const os = detectOS();

    return (
        <PublicSiteLayout title="下载客户端">
            <p className="public-site-lead fastai-dl-lead">选择你要用的客户端，下载对应系统的安装包。安装后的版本更新在客户端内自动完成，不需要再回来下载。</p>
            {catalog.isPending ? <div className="fastai-dl-skeleton" aria-label="正在获取最新版本" /> : null}
            {catalog.error ? <p className="public-site-empty">暂时无法读取版本信息，请稍后刷新重试。</p> : null}
            {catalog.data && !lines.length ? <p className="public-site-empty">安装包准备中，正式版本发布后会在这里显示。</p> : null}
            <div className="fastai-dl-list">
                {lines.map((line) => (
                    <DownloadHero key={line.id} line={line} product={line.products[0]} os={os} />
                ))}
            </div>

            <section className="public-site-section fastai-dl-guide" aria-labelledby="fastai-dl-steps">
                <h2 id="fastai-dl-steps">三步完成安装</h2>
                <ol className="fastai-site-steps">
                    <li>
                        <strong>下载安装包</strong>
                        <span>按电脑系统选择安装包；页面已为你推荐当前设备的版本。</span>
                    </li>
                    <li>
                        <strong>安装并打开</strong>
                        <span>Windows 双击安装；macOS 把应用拖进「应用程序」，首次打开如有提示，在「系统设置 › 隐私与安全性」中允许。</span>
                    </li>
                    <li>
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

function DownloadHero({ line, product, os }: { line: CatalogProductLine; product: CatalogProduct; os: VisitorOS }) {
    const current = product.current;
    const assets = (product.installer?.assets ?? []).filter((asset) => asset.platform !== "renderer");
    const primary = recommendedAsset(assets, os) ?? null;
    const others = assets.filter((asset) => asset !== primary);
    const published = current?.published_at ? new Date(current.published_at) : null;
    const date = published && !Number.isNaN(published.getTime()) ? published.toLocaleDateString("zh-CN") : "";
    const platforms = Array.from(new Set(assets.map((asset) => (asset.platform === "windows" ? "Windows" : asset.platform === "macos" ? "macOS" : clientAssetLabel(asset)))));

    return (
        <article className="fastai-dl-hero" id={`product-${product.productId}`} aria-labelledby={`fastai-dl-${product.productId}`}>
            <div className="fastai-dl-body">
                <span className="fastai-site-kicker">{line.name}</span>
                <div className="fastai-dl-title">
                    <h2 id={`fastai-dl-${product.productId}`}>{product.name}</h2>
                    {current ? <span className="public-site-badge">v{current.version}</span> : null}
                </div>
                {product.description ? <p className="fastai-dl-desc">{product.description}</p> : null}
                <p className="fastai-dl-meta">{current ? `稳定版${date ? ` · ${date} 发布` : ""}` : "正式版本即将发布"}</p>

                {assets.length && os === "other" ? <p className="fastai-dl-hint fastai-dl-desktop-note">这是电脑客户端，请在 Windows 或 macOS 电脑上下载安装。</p> : null}
                {assets.length ? (
                    <div className="fastai-dl-actions">
                        {primary ? (
                            <div className="fastai-dl-primary">
                                <a className="fastai-site-button is-primary fastai-dl-main-button" href={clientAssetHref(primary)} download>
                                    <Download className="size-4" aria-hidden />
                                    下载 {clientAssetLabel(primary)}
                                </a>
                                <span className="fastai-dl-hint">推荐当前设备{primary.size_bytes ? ` · ${formatClientBytes(primary.size_bytes)}` : ""}</span>
                            </div>
                        ) : null}
                        {others.length ? (
                            <div className="fastai-dl-others">
                                {primary ? <span className="fastai-dl-hint">其他平台</span> : null}
                                <div className="fastai-dl-other-buttons">
                                    {others.map((asset) => (
                                        <a key={`${asset.platform}-${asset.arch}-${asset.sha256}`} className={primary ? "fastai-site-button" : "fastai-site-button is-primary fastai-dl-main-button"} href={clientAssetHref(asset)} download>
                                            {asset.platform === "macos" ? <Laptop className="size-4" aria-hidden /> : <Monitor className="size-4" aria-hidden />}
                                            {clientAssetLabel(asset)}
                                            {asset.size_bytes ? <small>{formatClientBytes(asset.size_bytes)}</small> : null}
                                        </a>
                                    ))}
                                </div>
                            </div>
                        ) : null}
                    </div>
                ) : (
                    <p className="fastai-dl-pending">安装包准备中，发布后会在这里出现下载按钮。</p>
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
                                <summary>校验文件完整性（SHA-256）</summary>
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
                <div className="fastai-dl-icon">{Array.from(product.name)[0] ?? "客"}</div>
                <strong>{product.name}</strong>
                {platforms.length ? (
                    <div className="fastai-dl-chips">
                        {platforms.map((name) => (
                            <span key={name}>{name}</span>
                        ))}
                    </div>
                ) : null}
                <ul className="fastai-dl-perks">
                    <li>
                        <RefreshCw className="size-3.5" />
                        客户端内自动更新
                    </li>
                    <li>
                        <ShieldCheck className="size-3.5" />
                        安装包签名校验
                    </li>
                </ul>
            </div>
        </article>
    );
}

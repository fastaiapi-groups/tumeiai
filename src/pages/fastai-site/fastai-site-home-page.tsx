// fastai：官网产品页（/prod）——产品矩阵、上手步骤、合作与联系方式。游客可访问。
import { ArrowRight, ArrowUpRight, Bot, Check, Clapperboard, CodeXml, Handshake, Mail, Palette, Sparkles, Workflow } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";

import { useFastaiSiteInfo } from "@/hooks/use-fastai-site-info";
import { PublicSiteLayout } from "@/pages/public-site/public-site-layout";

import { FASTAI_SITE_PRODUCTS, type FastaiSiteProduct } from "./fastai-site-products";
import "./fastai-site.css";
import "./fastai-site-home.css";

// 每个产品的图标与色相，只用于装饰。
const PRODUCT_LOOK: Record<string, { icon: ReactNode; hue: number }> = {
    "fastai-api": { icon: <Bot className="size-5" />, hue: 200 },
    "tumei-api": { icon: <Workflow className="size-5" />, hue: 256 },
    "turing-design": { icon: <Palette className="size-5" />, hue: 168 },
    manju: { icon: <Clapperboard className="size-5" />, hue: 24 },
    codexplus: { icon: <CodeXml className="size-5" />, hue: 284 },
};

export default function FastaiSiteLandingPage() {
    const { info } = useFastaiSiteInfo();
    const email = info?.contactEmail?.trim();
    const note = info?.contactNote?.trim();

    const hero = (
        <section className="fastai-banner fastai-home-banner" aria-labelledby="fastai-home-heading">
            <div className="fastai-banner-inner">
                <span className="fastai-banner-eyebrow">
                    <Sparkles className="size-3.5" aria-hidden />
                    模型 API · 在线创作 · 桌面客户端
                </span>
                <h1 id="fastai-home-heading">
                    让想法，<em>成为作品</em>
                </h1>
                <p className="fastai-banner-lead">两款模型 API 服务、在线创作平台与桌面客户端。从接口接入到成片创作，按用途选择入口，每个产品都可以独立使用。</p>
                <div className="fastai-home-cta">
                    <Link className="fastai-home-button is-primary" to="/">
                        开始在线创作
                        <ArrowRight className="size-4" aria-hidden />
                    </Link>
                    <Link className="fastai-home-button" to="/download">
                        下载客户端
                    </Link>
                    <Link className="fastai-home-button is-quiet" to="/help">
                        查看使用指南
                    </Link>
                    <Link className="fastai-home-button is-quiet" to="/tutorials">
                        看视频教程
                    </Link>
                </div>
            </div>
        </section>
    );

    return (
        <PublicSiteLayout title="让想法，成为作品" hero={hero}>
            <section className="fastai-home-section" aria-labelledby="fastai-site-products">
                <h2 id="fastai-site-products" className="fastai-section-title">
                    产品
                </h2>
                <p className="fastai-section-lead">按用途挑一个开始，账号在各产品之间通用。</p>
                <div className="fastai-home-products">
                    {FASTAI_SITE_PRODUCTS.map((product) => (
                        <ProductCard key={product.key} product={product} />
                    ))}
                </div>
            </section>

            <section className="fastai-home-section" aria-labelledby="fastai-site-steps">
                <h2 id="fastai-site-steps" className="fastai-section-title">
                    三步开始
                </h2>
                <ol className="fastai-home-steps">
                    <li>
                        <strong>选择产品</strong>
                        <span>在线做图做视频用图灵设计，做漫剧用漫剧客户端，写代码用 Codex++，自己开发接入用 API 服务。</span>
                    </li>
                    <li>
                        <strong>注册并准备额度</strong>
                        <span>注册账号，按所用产品的页面提示准备余额或授权。</span>
                    </li>
                    <li>
                        <strong>开始创作</strong>
                        <span>先做一次简单请求确认可用，再开始正式作品。遇到问题先看使用指南。</span>
                    </li>
                </ol>
            </section>

            <section className="fastai-home-section" aria-labelledby="fastai-site-business">
                <h2 id="fastai-site-business" className="fastai-section-title">
                    商务合作
                </h2>
                <div className="fastai-home-business">
                    <article className="fastai-home-panel is-accent">
                        <span className="fastai-home-panel-icon" aria-hidden>
                            <Handshake className="size-5" />
                        </span>
                        <h3>成为合作伙伴</h3>
                        <p>商户与代理可分销漫剧客户端授权、拥有自己的品牌客户端，或开通 API 代理。登录后在合作伙伴中心提交申请。</p>
                        <Link className="fastai-home-link" to="/partner">
                            进入合作伙伴中心
                            <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                    </article>
                    <article className="fastai-home-panel">
                        <span className="fastai-home-panel-icon" aria-hidden>
                            <Mail className="size-5" />
                        </span>
                        <h3>联系我们</h3>
                        {email ? (
                            <p>
                                邮箱：<a href={`mailto:${email}`}>{email}</a>
                            </p>
                        ) : null}
                        {note ? <p>{note}</p> : null}
                        {!email && !note ? <p>联系方式见页面底部。</p> : null}
                        <p>企业采购、定制模型接入与批量授权，请注明用途与预计用量。</p>
                    </article>
                </div>
            </section>
        </PublicSiteLayout>
    );
}

function ProductCard({ product }: { product: FastaiSiteProduct }) {
    const look = PRODUCT_LOOK[product.key] ?? { icon: <Sparkles className="size-5" />, hue: 200 };
    return (
        <article className="fastai-home-product" style={{ "--home-hue": look.hue } as CSSProperties}>
            <div className="fastai-home-product-head">
                <span className="fastai-home-product-icon" aria-hidden>
                    {look.icon}
                </span>
                <span className="fastai-home-kind">{product.kind}</span>
            </div>
            <h3>{product.name}</h3>
            <p>{product.summary}</p>
            <ul>
                {product.points.map((point) => (
                    <li key={point}>
                        <Check className="size-3.5" aria-hidden />
                        {point}
                    </li>
                ))}
            </ul>
            <div className="fastai-home-product-links">
                {product.links.map((link) =>
                    link.external ? (
                        <a key={link.href} className="fastai-home-link" href={link.href} target="_blank" rel="noreferrer">
                            {link.label}
                            <ArrowUpRight className="size-3.5" aria-hidden />
                        </a>
                    ) : (
                        <Link key={link.href} className="fastai-home-link" to={link.href}>
                            {link.label}
                            <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                    ),
                )}
            </div>
        </article>
    );
}

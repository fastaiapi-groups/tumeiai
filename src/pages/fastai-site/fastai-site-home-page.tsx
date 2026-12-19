// fastai：官网首页——产品矩阵、上手步骤、合作与联系方式。游客可访问。
import { Link } from "react-router";

import { useFastaiSiteInfo } from "@/hooks/use-fastai-site-info";
import { PublicSiteLayout } from "@/pages/public-site/public-site-layout";

import { FASTAI_SITE_PRODUCTS } from "./fastai-site-products";
import "./fastai-site.css";

export default function FastaiSiteLandingPage() {
    const { info } = useFastaiSiteInfo();
    const email = info?.contactEmail?.trim();
    const note = info?.contactNote?.trim();
    return (
        <PublicSiteLayout title="让想法，成为作品">
            <p className="public-site-lead">两款模型 API 服务、在线创作平台与桌面客户端。从接口接入到成片创作，按用途选择入口，每个产品都可以独立使用。</p>
            <div className="fastai-site-cta">
                <Link className="fastai-site-button is-primary" to="/">
                    开始在线创作
                </Link>
                <Link className="fastai-site-button" to="/site/downloads">
                    下载客户端
                </Link>
                <Link className="fastai-site-button" to="/help">
                    查看使用指南
                </Link>
            </div>

            <section className="public-site-section" aria-labelledby="fastai-site-products">
                <h2 id="fastai-site-products">产品</h2>
                <div className="fastai-site-products">
                    {FASTAI_SITE_PRODUCTS.map((product) => (
                        <article key={product.key} className="public-site-card fastai-site-product">
                            <span className="fastai-site-kicker">{product.kind}</span>
                            <h3>{product.name}</h3>
                            <p>{product.summary}</p>
                            <ul>
                                {product.points.map((point) => (
                                    <li key={point}>{point}</li>
                                ))}
                            </ul>
                            <div className="fastai-site-product-links">
                                {product.links.map((link) =>
                                    link.external ? (
                                        <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                                            {link.label} ↗
                                        </a>
                                    ) : (
                                        <Link key={link.href} to={link.href}>
                                            {link.label} →
                                        </Link>
                                    ),
                                )}
                            </div>
                        </article>
                    ))}
                </div>
            </section>

            <section className="public-site-section" aria-labelledby="fastai-site-steps">
                <h2 id="fastai-site-steps">三步开始</h2>
                <ol className="fastai-site-steps">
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

            <section className="public-site-section" aria-labelledby="fastai-site-business">
                <h2 id="fastai-site-business">商务合作</h2>
                <div className="public-site-cards">
                    <article className="public-site-card">
                        <h3>成为合作伙伴</h3>
                        <p>商户与代理可分销漫剧客户端授权、拥有自己的品牌客户端，或开通 API 代理。登录后在合作伙伴中心提交申请。</p>
                        <p>
                            <Link to="/partner">进入合作伙伴中心 →</Link>
                        </p>
                    </article>
                    <article className="public-site-card">
                        <h3>联系我们</h3>
                        {email || note ? (
                            <>
                                {email ? (
                                    <p>
                                        邮箱：<a href={`mailto:${email}`}>{email}</a>
                                    </p>
                                ) : null}
                                {note ? <p>{note}</p> : null}
                            </>
                        ) : (
                            <p>联系方式见页面底部。</p>
                        )}
                        <p>企业采购、定制模型接入与批量授权，请注明用途与预计用量。</p>
                    </article>
                </div>
            </section>
        </PublicSiteLayout>
    );
}

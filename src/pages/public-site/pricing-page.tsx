// fastai：游客可访问的价格页——订阅套餐、积分充值套餐、支付方式与退款说明。数据来自 /api/public/fastai/pricing。
import { useEffect, useState } from "react";
import { Link } from "react-router";

import { useFastaiSiteInfo } from "@/hooks/use-fastai-site-info";
import { formatBytes } from "@/lib/image-utils";
import { formatYuanFastai } from "@/lib/site-info-fastai";
import { formatPaymentAmount } from "@/services/api/payments";
import { getFastaiPublicPricing, type FastaiPublicPlanPrice, type FastaiPublicPricing } from "@/services/api/site-info-fastai";

import { PolicyText, PublicSiteLayout } from "./public-site-layout";

const INTERVAL_LABEL: Record<string, string> = { day: "天", week: "周", month: "月", year: "年" };

function intervalText(price: FastaiPublicPlanPrice) {
    const unit = INTERVAL_LABEL[price.billingInterval] || price.billingInterval;
    return price.intervalCount > 1 ? `${price.intervalCount} ${unit}` : unit;
}

function credits(micro: number) {
    return (micro / 1_000_000).toLocaleString("zh-CN", { maximumFractionDigits: 2 });
}

export default function PricingPage() {
    const { info } = useFastaiSiteInfo();
    const [pricing, setPricing] = useState<FastaiPublicPricing | null>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        getFastaiPublicPricing()
            .then((result) => {
                if (!cancelled) setPricing(result.pricing);
            })
            .catch((reason) => {
                if (!cancelled) setError(reason instanceof Error ? reason.message : "价格加载失败");
            });
        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <PublicSiteLayout title="价格与充值">
            <p className="public-site-lead">按需充值积分，用于站内 AI 图片、视频、文字等创作服务计费；价格以人民币（或页面标注的货币）计，登录后在「钱包」中充值。</p>
            {error ? <p className="public-site-empty">{error}</p> : null}
            {!pricing && !error ? <p className="public-site-empty">正在加载…</p> : null}

            {pricing?.subscriptionEnabled && pricing.plans.length ? (
                <section className="public-site-section">
                    <h2>订阅套餐</h2>
                    <div className="public-site-cards">
                        {pricing.plans.map((plan) => (
                            <article key={plan.name} className={plan.featured ? "public-site-card is-featured" : "public-site-card"}>
                                <header>
                                    <h3>{plan.name}</h3>
                                    {plan.badgeText ? <span className="public-site-badge">{plan.badgeText}</span> : null}
                                </header>
                                {plan.tagline ? <p>{plan.tagline}</p> : null}
                                <ul className="public-site-prices">
                                    {plan.prices.map((price, index) => (
                                        <li key={index}>
                                            <strong>{formatPaymentAmount(price.amountMinor, price.currency)}</strong> / {intervalText(price)}
                                            {price.includedMicrocredits > 0 ? <span>含 {credits(price.includedMicrocredits)} 积分</span> : null}
                                        </li>
                                    ))}
                                </ul>
                                {plan.features.length ? (
                                    <ul className="public-site-features">
                                        {plan.features.map((feature) => (
                                            <li key={feature}>{feature}</li>
                                        ))}
                                    </ul>
                                ) : null}
                                {plan.description ? <p className="public-site-muted">{plan.description}</p> : null}
                            </article>
                        ))}
                    </div>
                </section>
            ) : null}

            {pricing ? (
                <section className="public-site-section">
                    <h2>积分充值</h2>
                    {pricing.topupProducts.length ? (
                        <div className="public-site-cards">
                            {pricing.topupProducts.map((product) => (
                                <article key={`${product.name}-${product.amountFen}`} className="public-site-card">
                                    <header>
                                        <h3>{product.name}</h3>
                                    </header>
                                    <p className="public-site-price">{formatPaymentAmount(product.amountFen, product.currency)}</p>
                                    <p>
                                        {product.kind === "storage"
                                            ? `存储空间 ${formatBytes(product.storageBytes || 0)}${product.storageDurationDays ? ` · ${product.storageDurationDays} 天` : " · 永久"}`
                                            : `到账 ${credits(product.creditsMicrocredits)} 积分`}
                                    </p>
                                    {product.description ? <p className="public-site-muted">{product.description}</p> : null}
                                </article>
                            ))}
                        </div>
                    ) : (
                        <p className="public-site-empty">充值套餐正在配置中。</p>
                    )}
                </section>
            ) : null}

            <section className="public-site-section">
                <h2>支付方式</h2>
                {info?.scanPayMethods?.length ? (
                    <>
                        <p>支持{info.scanPayMethods.join("、")}扫码充值余额，在站内弹框中显示二维码，支付完成后积分自动到账（1 元 = 1 积分）。</p>
                        <p>
                            登录后点击左下角余额进入「钱包」即可充值。还没有账号？<Link to="/login">登录 / 注册</Link>
                        </p>
                    </>
                ) : info?.alipayEnabled ? (
                    <>
                        <p>支持支付宝扫码支付，在站内弹框中显示二维码，支付完成后积分即时到账。{info.alipaySingleLimitFen ? `支付宝单笔最多 ${formatYuanFastai(info.alipaySingleLimitFen)} 元。` : ""}</p>
                        <p>
                            登录后点击左下角余额进入「钱包」即可充值。还没有账号？<Link to="/login">登录 / 注册</Link>
                        </p>
                    </>
                ) : (
                    <p>
                        在线支付正在接入中，如需充值请通过页面底部的联系方式联系我们。还没有账号？<Link to="/login">登录 / 注册</Link>
                    </p>
                )}
            </section>

            <section className="public-site-section">
                <h2>退款与售后</h2>
                {info ? <PolicyText content={info.refundPolicyContent} empty="退款与售后说明正在完善中。" /> : <p className="public-site-empty">正在加载…</p>}
                <p>
                    完整说明见 <a href="/legal/refund">《退款与售后说明》</a>。
                </p>
            </section>
        </PublicSiteLayout>
    );
}

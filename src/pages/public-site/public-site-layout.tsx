// fastai：游客可访问的公开页面外壳（官网首页、下载、帮助、价格、协议、隐私、退款）。不需要登录，顶部品牌 + 入口，底部站点页脚。
import type { ReactNode } from "react";
import { useEffect } from "react";
import { Link } from "react-router";

import { FastaiSiteFooter } from "@/components/layout/fastai-site-footer";
import { PLATFORM_BRAND_EN } from "@/lib/platform-brand";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import { useUserStore } from "@/stores/use-user-store";

import "./public-site.css";

// hero 传入时替换默认的 h1 标题（下载页用整幅横幅）。
export function PublicSiteLayout({ title, hero, children }: { title: string; hero?: ReactNode; children: ReactNode }) {
    const appearance = useAppearanceStore((state) => state.appearance);
    const user = useUserStore((state) => state.user);
    useEffect(() => {
        document.title = `${title} - ${appearance.brandName}`;
    }, [title, appearance.brandName]);
    return (
        <div className="public-site">
            <header className="public-site-header">
                <Link to="/" className="public-site-brand">
                    {appearance.logoUrl ? <img src={appearance.logoUrl} alt="" width={28} height={28} /> : null}
                    <span>
                        <strong>{appearance.brandName}</strong>
                        {appearance.customBrand ? null : <small>{PLATFORM_BRAND_EN}</small>}
                    </span>
                </Link>
                <nav aria-label="主要入口" className="public-site-nav">
                    {appearance.customBrand ? null : (
                        <>
                            <Link to="/prod">产品</Link>
                            <Link to="/download">下载</Link>
                            <Link to="/help">帮助</Link>
                            <Link to="/tutorials">视频教程</Link>
                        </>
                    )}
                    <Link to="/">开始创作</Link>
                    <Link to="/pricing">价格与充值</Link>
                    {user ? null : <Link to="/login">登录</Link>}
                </nav>
            </header>
            {hero}
            <main className="public-site-main">
                {hero ? null : <h1>{title}</h1>}
                {children}
            </main>
            <FastaiSiteFooter />
        </div>
    );
}

export function PolicyText({ content, empty }: { content: string; empty: string }) {
    const paragraphs = content
        .trim()
        .split(/\n\s*\n/)
        .map((item) => item.trim())
        .filter(Boolean);
    if (!paragraphs.length) return <p className="public-site-empty">{empty}</p>;
    return (
        <div className="public-site-policy">
            {paragraphs.map((paragraph, index) => {
                const [first, ...rest] = paragraph.split("\n");
                const heading = /^[一二三四五六七八九十百]+、/.test(first) && first.length <= 40;
                return heading ? (
                    <section key={index}>
                        <h2>{first}</h2>
                        {rest.length ? <p>{rest.join("\n")}</p> : null}
                    </section>
                ) : (
                    <p key={index}>{paragraph}</p>
                );
            })}
        </div>
    );
}

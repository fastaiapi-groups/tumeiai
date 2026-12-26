// fastai：帮助中心首页与文章页。游客可访问，Markdown 正文用 react-markdown 渲染。
import ReactMarkdown from "react-markdown";
import { Link, useParams } from "react-router";
import remarkGfm from "remark-gfm";

import { PublicSiteLayout } from "@/pages/public-site/public-site-layout";

import { FASTAI_HELP_ARTICLES, findFastaiHelpArticle } from "./fastai-help-articles";
import "./fastai-help.css";

export function FastaiHelpIndexPage() {
    const categories = Array.from(new Set(FASTAI_HELP_ARTICLES.map((article) => article.category)));
    return (
        <PublicSiteLayout title="使用指南">
            <p className="public-site-lead">安装、账号密钥、图片生成与客户端激活，跟着步骤一步步操作。</p>
            <p>
                更喜欢看视频？<Link to="/tutorials">打开视频教程</Link>
            </p>
            {categories.map((category) => (
                <section key={category} className="public-site-section" aria-label={category}>
                    <h2>{category}</h2>
                    <div className="public-site-cards">
                        {FASTAI_HELP_ARTICLES.filter((article) => article.category === category).map((article) => (
                            <Link key={article.slug} to={`/help/${article.slug}`} className="public-site-card fastai-help-card">
                                <h3>{article.title}</h3>
                                <p>{article.summary}</p>
                            </Link>
                        ))}
                    </div>
                </section>
            ))}
        </PublicSiteLayout>
    );
}

export function FastaiHelpArticlePage() {
    const { slug } = useParams();
    const article = findFastaiHelpArticle(slug);
    if (!article) {
        return (
            <PublicSiteLayout title="没有找到这篇文档">
                <p className="public-site-empty">文档可能已移动或下线。</p>
                <p>
                    <Link to="/help">返回使用指南 →</Link>
                </p>
            </PublicSiteLayout>
        );
    }
    return (
        <PublicSiteLayout title={article.title}>
            <nav className="fastai-help-breadcrumb" aria-label="面包屑">
                <Link to="/help">使用指南</Link>
                <span aria-hidden>/</span>
                <span>{article.category}</span>
            </nav>
            <div className="fastai-help-layout">
                <article className="fastai-help-article">
                    <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                            a: ({ children, href }) =>
                                href?.startsWith("/") ? (
                                    <Link to={href}>{children}</Link>
                                ) : (
                                    <a href={href} target="_blank" rel="noreferrer">
                                        {children}
                                    </a>
                                ),
                            table: ({ children }) => (
                                <div className="fastai-help-table">
                                    <table>{children}</table>
                                </div>
                            ),
                        }}
                    >
                        {article.content}
                    </ReactMarkdown>
                </article>
                <aside className="fastai-help-aside" aria-label="全部文档">
                    <strong>全部文档</strong>
                    {FASTAI_HELP_ARTICLES.map((item) => (
                        <Link key={item.slug} to={`/help/${item.slug}`} aria-current={item.slug === article.slug ? "page" : undefined}>
                            {item.title}
                        </Link>
                    ))}
                </aside>
            </div>
        </PublicSiteLayout>
    );
}

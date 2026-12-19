// fastai：帮助文档目录。正文是 content/*.md，改内容只改 Markdown，不动页面代码。
import codex from "./content/codex.md?raw";
import downloads from "./content/downloads.md?raw";
import faq from "./content/faq.md?raw";
import gettingStarted from "./content/getting-started.md?raw";
import imageGeneration from "./content/image-generation.md?raw";
import manjuClient from "./content/manju-client.md?raw";

export type FastaiHelpArticle = {
    slug: string;
    category: string;
    title: string;
    summary: string;
    content: string;
};

export const FASTAI_HELP_ARTICLES: FastaiHelpArticle[] = [
    { slug: "codex", category: "桌面应用", title: "Codex++ 从零上手", summary: "安装、登录、启动，再用内置技能生成图片和视频。", content: codex },
    { slug: "manju-client", category: "桌面应用", title: "漫剧客户端安装与激活", summary: "下载安装、用卡密激活、设备数量与授权问题。", content: manjuClient },
    { slug: "downloads", category: "桌面应用", title: "下载与安装", summary: "去哪里下载、如何校验安装包、各平台安装与更新。", content: downloads },
    { slug: "getting-started", category: "API 服务", title: "账号与密钥", summary: "注册、准备余额、创建 API 密钥与安全提醒。", content: gettingStarted },
    { slug: "image-generation", category: "API 服务", title: "图片生成使用说明", summary: "文字生图、图片编辑、GIF 与 SVG，以及描述写法和限制。", content: imageGeneration },
    { slug: "faq", category: "常见问题", title: "常见问题", summary: "收不到验证码、调用报错、生成失败的排查顺序。", content: faq },
];

export function findFastaiHelpArticle(slug: string | undefined) {
    return FASTAI_HELP_ARTICLES.find((article) => article.slug === slug);
}

// fastai：官网首页的产品矩阵。对外文案不出现上游厂商或渠道名称；外链只用自有域名。
export type FastaiSiteProduct = {
    key: string;
    kind: string;
    name: string;
    summary: string;
    points: string[];
    links: { label: string; href: string; external?: boolean }[];
};

export const FASTAI_SITE_PRODUCTS: FastaiSiteProduct[] = [
    {
        key: "turing-design",
        kind: "在线创作",
        name: "图灵设计",
        summary: "在浏览器里完成图片与视频创作，参考、灵感和结果同在一块画布。",
        points: ["浏览器打开即用，也有桌面端", "图片、视频、音频生成", "画布式管理素材"],
        links: [
            { label: "开始创作", href: "/" },
            { label: "下载桌面端", href: "/download#product-turing-desktop" },
            { label: "视频教程", href: "/tutorials" },
        ],
    },
    {
        key: "fastai-api",
        kind: "模型 API · 01",
        name: "FastAi API",
        summary: "面向编程、对话与应用接入的模型 API 服务，Codex++ 默认使用。",
        points: ["兼容常见接口格式", "按分组创建密钥", "图片生成与编辑"],
        links: [
            { label: "进入控制台", href: "https://fastaiapi.cloud", external: true },
            { label: "账号与密钥", href: "/help/getting-started" },
        ],
    },
    {
        key: "tumei-api",
        kind: "模型 API · 02",
        name: "TuMei API",
        summary: "对话、图片与视频模型 API，适合创作工具和工作流接入。",
        points: ["图片与视频模型", "统一视频接口", "企业专享分组"],
        links: [
            { label: "进入控制台", href: "https://tumeiapi.com", external: true },
            { label: "图片生成说明", href: "/help/image-generation" },
        ],
    },
    {
        key: "manju",
        kind: "漫剧创作",
        name: "漫剧客户端",
        summary: "从剧本到成片，一个工作台完成角色、分镜与视频。",
        points: ["项目与剧本管理", "云端生成与预览", "Windows · macOS · Android"],
        links: [
            { label: "下载客户端", href: "/download" },
            { label: "安装与激活", href: "/help/manju-client" },
            { label: "短剧视频教程", href: "/tutorials/short-drama" },
        ],
    },
    {
        key: "codexplus",
        kind: "桌面编程",
        name: "Codex++",
        summary: "定制版桌面编程助手，登录即用，模型自动配置。",
        points: ["账号与密钥通用", "内置图片 / 视频技能", "客户端内自动更新"],
        links: [
            { label: "下载", href: "/download" },
            { label: "上手教程", href: "/help/codex" },
        ],
    },
];

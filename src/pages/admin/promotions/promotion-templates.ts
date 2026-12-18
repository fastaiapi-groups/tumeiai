import { renderPromotionEmail, type PromotionEmailContent } from "./promotion-email-layout";

export type PromotionTemplate = { id: string; name: string; description: string; subject: string; content: PromotionEmailContent };

const DESIGN_SITE = "https://tumeiai.com";
const API_SITE = "https://tumeiapi.com";

// 内置模板措辞刻意平实：邮件服务的反垃圾规则会拦截“低至、官方价几折、不用白不用”等促销用语。
export const promotionTemplates: PromotionTemplate[] = [
    {
        id: "price-list",
        name: "模型价目清单",
        description: "按条、按张、按秒列出常用模型价格，附设计站和接口站入口",
        subject: "图美 AI 本月模型价格一览",
        content: {
            brand: "图美 AI",
            headline: "本月常用模型价格一览",
            intro: "你好，整理了近期大家用得最多的几款模型和对应价格，按实际生成量计费，方便你估算项目成本。",
            priceRows: [
                { name: "SD 2.0 满血版", spec: "720P · 参数全开", price: "¥0.4 / 条" },
                { name: "Happywan", spec: "参数全开", price: "¥2 / 条" },
                { name: "图片生成", spec: "常用图片模型", price: "¥0.003 / 张" },
                { name: "H3 视频", spec: "按生成时长计费", price: "¥0.01 / 秒" },
            ],
            priceNote: "价格以网站下单页为准，失败任务不扣费。",
            ctas: [
                { text: "在线设计", url: DESIGN_SITE, note: "设计：tumeiai.com" },
                { text: "API 接口", url: API_SITE, note: "中转：tumeiapi.com" },
            ],
            closing: "有批量或团队需求，回复这封邮件即可联系我们。",
        },
    },
    {
        id: "two-sites",
        name: "双站介绍",
        description: "一封邮件介绍创作工作台和模型接口两个入口",
        subject: "做图、做视频、接模型，两个入口都在这里",
        content: {
            brand: "图美 AI",
            headline: "创作和开发，各有一个顺手的入口",
            intro: "你好，向你介绍图美的两个平台：一个面向内容创作，一个面向开发接入。",
            sections: [
                { title: "图美 AI 创作工作台", body: "输入一句话生成图片和视频，带剧本构思、分镜画布和短剧制作流程，适合短视频、短剧和电商素材。" },
                { title: "图美 API 模型接口", body: "一个账号、一个密钥调用多家主流文本、图片和视频模型，按量计费，接入文档齐全。" },
            ],
            ctas: [
                { text: "体验创作工作台", url: DESIGN_SITE },
                { text: "查看接口文档", url: API_SITE },
            ],
            closing: "感谢关注，如有问题欢迎直接回复这封邮件。",
            accent: "#2563eb",
        },
    },
    {
        id: "feature-launch",
        name: "新功能上线",
        description: "介绍一项新功能，附使用步骤和入口按钮",
        subject: "图美 AI 新功能上线：视频复刻",
        content: {
            brand: "图美 AI · 新功能",
            headline: "视频复刻上线了",
            intro: "上传一段参考视频，系统会拆解镜头、人物和节奏，再用你选择的模型重新生成一版。",
            sections: [
                { title: "第一步：上传参考视频", body: "支持常见视频格式，自动识别分镜和台词。" },
                { title: "第二步：调整人物和风格", body: "可替换人物形象、性别和画面风格，逐镜头修改提示词。" },
                { title: "第三步：出片", body: "一次生成多个版本，挑选满意的直接下载。" },
            ],
            ctas: [{ text: "马上试试", url: DESIGN_SITE }],
            closing: "使用中有任何建议，欢迎回复告诉我们。",
            accent: "#7c3aed",
        },
    },
    {
        id: "event",
        name: "活动通知",
        description: "节日或阶段性活动通知，强调时间和参与方式",
        subject: "图美 AI 创作者活动开始报名",
        content: {
            brand: "图美 AI · 活动",
            headline: "创作者活动开始报名",
            intro: "本期活动面向所有图美用户，用 AI 完成一支短片或一组海报即可参与。",
            sections: [
                { title: "活动时间", body: "以活动页公布的时间为准。" },
                { title: "参与方式", body: "登录网站，在活动页提交作品链接，入选作品会在首页展示。" },
            ],
            ctas: [{ text: "查看活动详情", url: DESIGN_SITE }],
            closing: "期待你的作品。",
            accent: "#ea580c",
        },
    },
];

export function promotionTemplateHTML(template: PromotionTemplate) {
    return renderPromotionEmail(template.content);
}

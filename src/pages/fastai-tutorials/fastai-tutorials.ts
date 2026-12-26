// fastai：视频教程目录。视频和封面放在平台服务器的 /tutorial-media/，不进仓库；换视频时上传到新目录并改下面的版本号，避免用户看到旧缓存。
const MEDIA_BASE = "/tutorial-media/v1";

export type FastaiTutorialSlug = "batch-redraw" | "style-redraw" | "precise-redraw" | "grid-redraw" | "short-drama" | "canvas" | "ecommerce";

export type FastaiTutorial = {
    slug: FastaiTutorialSlug;
    group: string;
    title: string;
    summary: string;
    /** 视频总时长（秒）。 */
    duration: number;
    /** 对应的功能页面。 */
    action: { label: string; to: string };
    /** 章节：[开始秒数, 标题]。 */
    chapters: [number, string][];
};

export const FASTAI_TUTORIALS: FastaiTutorial[] = [
    {
        slug: "short-drama",
        group: "创作",
        title: "短剧制作",
        summary: "从一份剧本开始，做出人物、分镜和视频，导出一集短剧。",
        duration: 657,
        action: { label: "去做短剧", to: "/projects" },
        chapters: [
            [0, "五个步骤先看懂"],
            [33, "准备剧本"],
            [52, "新建短剧"],
            [94, "选集数、风格和画幅"],
            [155, "开工前的设置"],
            [267, "先便宜试做，设好预算"],
            [336, "检查剧本和镜头"],
            [379, "确认人物和参考图"],
            [448, "片场：审阅后生成视频"],
            [516, "检查、重做和失败重试"],
            [566, "合成并导出成片"],
        ],
    },
    {
        slug: "canvas",
        group: "创作",
        title: "自由画布",
        summary: "用节点和连线把文字、图片、视频串起来，一步步做出连续镜头。",
        duration: 604,
        action: { label: "打开自由画布", to: "/canvas" },
        chapters: [
            [0, "画布是怎么用的"],
            [30, "新建和认识界面"],
            [88, "四种常用节点"],
            [115, "写提示词，生成图片"],
            [177, "修图和版本历史"],
            [209, "连线，图片变视频"],
            [315, "接着做下一段视频"],
            [350, "用分镜脚本批量做"],
            [421, "角色卡和 @ 引用"],
            [458, "整理画布，用助手帮忙"],
            [516, "批量创作、下载和分享"],
        ],
    },
    {
        slug: "ecommerce",
        group: "创作",
        title: "电商 Agent",
        summary: "上传商品照片，做出一整套风格统一的主图、场景图和细节图。",
        duration: 461,
        action: { label: "去做商品图", to: "/ecommerce" },
        chapters: [
            [0, "它能做什么"],
            [24, "选任务，上传商品图"],
            [64, "填商品资料"],
            [127, "选平台、比例和张数"],
            [196, "两种走法怎么选"],
            [227, "选视觉风格并出图"],
            [278, "检查，只改一张"],
            [323, "先审方案，再出图"],
            [390, "导出和拼长图"],
            [410, "做成商品视频"],
        ],
    },
    {
        slug: "batch-redraw",
        group: "转绘",
        title: "批量转绘",
        summary: "整部剧一次交上去，每集自动排队换画风，适合集数多的情况。",
        duration: 462,
        action: { label: "去批量转绘", to: "/manju-batch" },
        chapters: [
            [0, "什么时候用批量转绘"],
            [38, "整理文件名，选择视频"],
            [72, "剧名和风格"],
            [109, "比例、时长和费用上限"],
            [147, "剧本检查和模型"],
            [202, "开始前再核对一次"],
            [213, "看进度，暂停和继续"],
            [282, "失败重跑，调高上限"],
            [342, "下载成品和剪映草稿"],
            [386, "单个镜头返修"],
        ],
    },
    {
        slug: "style-redraw",
        group: "转绘",
        title: "AI 转绘：画风转绘",
        summary: "单集精修：换画风、换人物、改剧本，中途确认两次。",
        duration: 533,
        action: { label: "去 AI 转绘", to: "/redraw" },
        chapters: [
            [0, "适合什么情况"],
            [32, "选择方式和原片"],
            [75, "选画风、写描述"],
            [104, "保留剧本或换人物"],
            [179, "模型、画幅和清晰度"],
            [232, "第一次确认：台词"],
            [324, "第二次确认：人物与剧本"],
            [417, "出片后检查和单镜头重做"],
            [451, "导出成片和剪映草稿"],
        ],
    },
    {
        slug: "precise-redraw",
        group: "转绘",
        title: "AI 转绘：精准转绘",
        summary: "内容和动作都不变，一个镜头对一个镜头地重画。",
        duration: 314,
        action: { label: "去 AI 转绘", to: "/redraw" },
        chapters: [
            [0, "适合什么情况"],
            [32, "选择方式和原片"],
            [54, "时长、费用、画风和声音"],
            [111, "切点和台词确认"],
            [159, "看宫格，只改一格"],
            [212, "检查成片，单镜头纠错"],
            [263, "下载和剪映草稿"],
        ],
    },
    {
        slug: "grid-redraw",
        group: "转绘",
        title: "AI 转绘：画风宫格版",
        summary: "换画风、换语言、换长相，做海外版首选。",
        duration: 353,
        action: { label: "去 AI 转绘", to: "/redraw" },
        chapters: [
            [0, "适合什么情况"],
            [30, "语言、画风和人物"],
            [66, "地区和台词语言"],
            [95, "字幕、设定图和声音"],
            [140, "确认原文、名字和译文"],
            [202, "看设定图和宫格"],
            [247, "检查成片，重做镜头"],
            [278, "字幕、加工版和导出"],
            [334, "四种转绘怎么选"],
        ],
    },
];

export const FASTAI_TUTORIAL_GROUPS = ["创作", "转绘"] as const;

export const fastaiTutorialVideo = (slug: FastaiTutorialSlug) => `${MEDIA_BASE}/${slug}.mp4`;
export const fastaiTutorialPoster = (slug: FastaiTutorialSlug) => `${MEDIA_BASE}/${slug}.jpg`;
export const findFastaiTutorial = (slug?: string) => FASTAI_TUTORIALS.find((item) => item.slug === slug);

/** 秒数写成 1:05 这样的时间。 */
export const formatTutorialTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

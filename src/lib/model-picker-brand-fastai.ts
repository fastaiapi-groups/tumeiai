import { customSiteBrand } from "@/lib/site-brand-fastai";

// fastai: 型号选择器的品牌信息：后台没配 Logo 时按型号名补，分组名由型号 ID 转成规范写法。

const iconRules: Array<[RegExp, string]> = [
    [/^(?:doubao|seedance|seedream)/, "ByteDance"],
    [/^(?:happywan|wan-?\d)/, "AlibabaCloud"],
    [/^(?:minimax|h3-)/, "Minimax"],
    [/^muse-(?:image|video)/, "Meta"],
    [/^gemini/, "Gemini"],
    [/^gpt-/, "OpenAI"],
    [/^deepseek/, "DeepSeek"],
    [/^midjourney/, "Midjourney"],
    [/^grok/, "XAI"],
    [/^suno/, "Suno"],
];

/** 平台自研型号（tuling-upscale、tuling-listen 等）固定用自有 Logo，不管后台配了什么。 */
export function fastaiOwnModelIcon(model: string) {
    return /^tuling-/i.test(model.trim()) ? "TuringAI" : "";
}

/** 后台没配 Logo 的平台型号按型号名匹配品牌；认不出返回空串，显示默认图标。 */
export function fastaiModelIcon(model: string) {
    const name = model.trim().toLowerCase();
    return iconRules.find(([pattern]) => pattern.test(name))?.[1] ?? "";
}

// 上游价格表会给出图标库里没有的名字，换成对应品牌
const iconAliases: Record<string, string> = { wan: "AlibabaCloud" };

/** 图标库没有的名字先按别名换成品牌，再交给图标库解析。 */
export function fastaiLogoAlias(icon?: string) {
    return iconAliases[icon?.trim().toLowerCase() ?? ""] ?? icon;
}

const words: Record<string, string> = {
    gpt: "GPT",
    tts: "TTS",
    hd: "HD",
    deepseek: "DeepSeek",
    minimax: "MiniMax",
    happywan: "HappyWan",
    doubao: "豆包",
    gemini: "Gemini",
    midjourney: "Midjourney",
    claude: "Claude",
    qwen: "Qwen",
    suno: "Suno",
    "4o": "4o",
};

/** 分组名是小写型号 ID 时转成规范写法（muse-video-2.0 → Muse Video 2.0）；后台写好的名称原样显示。 */
export function fastaiGroupLabel(label: string) {
    if (label === "tuling-upscale") return customSiteBrand() ? "高清放大" : "图灵高清放大";
    // 单个词只改认识的品牌，避免动到后台自定义的分组名
    if (!words[label] && !/^[a-z][a-z0-9.]*(?:-[a-z0-9.]+)+$/.test(label)) return label;
    return label
        .split("-")
        .map((word) => words[word] ?? word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
}

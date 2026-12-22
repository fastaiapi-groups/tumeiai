// fastai: 型号选择器的系列内版本名显示完整型号名（与中转 new-api 的型号 ID 一致，如 seedance-2.5-flash-gz-720-item），
// 不只显示去掉系列前缀后的片段（flash-gz-720-item）。系列标准版（展示名就是系列名）仍按上游显示。
// upstreamLabel 是上游按系列算出的版本名（"flash-gz-720-item" 或 "flash-gz-720-item · 渠道名"），variant 是其中的版本片段。
export function fastaiFullVariantLabel(upstreamLabel: string, family: { variant: string; standard: boolean }, displayName: string): string {
    const name = displayName.trim();
    if (family.standard || !name) return upstreamLabel;
    if (upstreamLabel === family.variant) return name;
    const prefix = `${family.variant} · `;
    if (upstreamLabel.startsWith(prefix)) return `${name} · ${upstreamLabel.slice(prefix.length)}`;
    return upstreamLabel;
}

const fastaiImageFamilyPattern = /^([a-z][\w.-]*?-\d+(?:\.\d+)*)(?:-(.+))?$/i;
// 「名称-v版本号」（midjourney-v7、midjourney-v8.2）按名称归一个系列。
const fastaiImageVersionFamilyPattern = /^([a-z][\w.-]*?)-v\d+(?:\.\d+)*(?:-.+)?$/i;
// 按品牌归一个系列的图片型号：Gemini 各版本、豆包 Seedream（doubao-seedream-5-5、seedream-5-pro）。
const fastaiImageBrandFamilies = [
    { pattern: /^gemini-/i, key: "gemini", label: "gemini" },
    { pattern: /^(?:doubao-)?seedream-/i, key: "doubao-seedream", label: "doubao-seedream" },
];

// fastai: 图片型号按「名称-版本号」前段分系列（gpt-image-2.5-flare、gpt-image-2.5-sunburst → gpt-image-2.5；seedream-5-pro → seedream-5），
// 系列内每行显示完整型号名。上游系列规则（Seedance / LTX / Wan / H3）优先，非图片型号不受影响。
export function fastaiImageFamily(capability: string | undefined, displayName: string): { key: string; label: string; variant: string; standard: boolean } | undefined {
    if (capability !== "image") return undefined;
    const name = displayName.trim();
    const brand = fastaiImageBrandFamilies.find((item) => item.pattern.test(name));
    if (brand) return { key: `image:${brand.key}`, label: brand.label, variant: name, standard: true };
    const match = fastaiImageVersionFamilyPattern.exec(name) ?? fastaiImageFamilyPattern.exec(name);
    if (!match) return undefined;
    // standard 让上游与本 hook 都直接用 variant（完整型号名）作行名。
    return { key: `image:${match[1].toLowerCase()}`, label: match[1], variant: name, standard: true };
}

const fastaiTextBrandPattern = /^([a-z]+)-/i;

// fastai: 文字型号按品牌（名称第一段）归一个系列：gpt-5.6-luna、gpt-6-astra → gpt；deepseek-*、gemini-*、claude-* 同理。
export function fastaiTextFamily(capability: string | undefined, displayName: string): { key: string; label: string; variant: string; standard: boolean } | undefined {
    if (capability !== "text") return undefined;
    const name = displayName.trim();
    const match = fastaiTextBrandPattern.exec(name);
    if (!match) return undefined;
    const brand = match[1].toLowerCase();
    return { key: `text:${brand}`, label: brand, variant: name, standard: true };
}

// fastai: 型号选择器的系列挂接点：图片、文字各按自己的规则分系列。
export function fastaiPickerFamily(capability: string | undefined, displayName: string) {
    return fastaiImageFamily(capability, displayName) ?? fastaiTextFamily(capability, displayName);
}

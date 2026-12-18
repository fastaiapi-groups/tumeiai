import { modelCapabilityConfigFor } from "@/lib/model-capabilities";
import { resolveModelGenerationDefaults } from "@/lib/model-selection";
import { runBackendGenerationTask } from "@/services/api/generation-task";
import { promotionAssetUrl } from "@/services/api/promotions";
import { resourceIdFromStorageKey } from "@/services/api/resources";
import type { AiConfig } from "@/stores/use-config-store";
import type { ReferenceImage } from "@/types/image";
import { renderPromotionEmail, type PromotionEmailContent } from "./promotion-email-layout";

export type PromotionStyle = "intro" | "price-list" | "launch" | "event";
export const promotionStyles: Array<{ value: PromotionStyle; label: string }> = [
    { value: "intro", label: "产品介绍" },
    { value: "price-list", label: "价目清单" },
    { value: "launch", label: "新功能上线" },
    { value: "event", label: "活动通知" },
];

export type PromotionLink = { label: string; url: string };
export type PromotionAiInput = {
    keywords: string;
    style: PromotionStyle;
    links: PromotionLink[];
    textModel: string;
    imageModel?: string;
    videoModel?: string;
    config: AiConfig;
    signal: AbortSignal;
    onStage?: (stage: string) => void;
};

type DraftCopy = {
    subject: string;
    brand: string;
    headline: string;
    intro: string;
    sections: Array<{ title: string; body: string }>;
    priceRows: Array<{ name: string; spec?: string; price: string }>;
    priceNote?: string;
    ctas: Array<{ text: string; linkIndex: number }>;
    closing?: string;
    imagePrompt?: string;
    videoPrompt?: string;
};

/** 每行“名称 网址”或只写网址；只接受 http/https，最多 4 个。 */
export function parsePromotionLinks(text: string): PromotionLink[] {
    return text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
            const match = line.match(/(https?:\/\/\S+)/i);
            if (!match) return undefined;
            const label = line
                .replace(match[1]!, "")
                .replace(/[：:]\s*$/, "")
                .trim();
            try {
                const url = new URL(match[1]!).toString();
                return { label: label || new URL(url).host, url };
            } catch {
                return undefined;
            }
        })
        .filter((item): item is PromotionLink => Boolean(item))
        .slice(0, 4);
}

const SYSTEM_PROMPT = `你是中文邮件营销文案编辑，为 AI 创作平台撰写推广邮件正文。只输出一个 JSON 对象，不要 Markdown 代码围栏或解释。
字段：subject（邮件标题，15-30 字，不含感叹号和表情）、brand（品牌署名，10 字内）、headline（正文大标题，20 字内）、intro（开场 1-2 句）、sections（0-4 个 {title, body}，body 60 字内）、priceRows（0-6 个 {name, spec, price}，只有用户提供了价格才填写，不得编造价格）、priceNote（价格说明，可空）、ctas（1-3 个 {text, linkIndex}，linkIndex 是用户链接列表的序号，从 0 开始，text 8 字内）、closing（结尾一句）、imagePrompt（一张横版主视觉配图的英文提示词，画面里不要出现文字）、videoPrompt（5 秒横版演示短片的英文提示词）。
写作要求：语气平实可信，像给熟人写信；避免会被邮件服务判为垃圾邮件的用语，例如“免费”“低至”“官方价几折”“限时抢购”“不用白不用”“最后机会”、全大写英文、连续感叹号、夸大承诺；不写用户没有给出的数字、时间和承诺；不得出现除用户链接外的网址。`;

function parseDraft(text: string, linkCount: number): DraftCopy {
    const body = text.trim().replace(/^```[a-z]*\n?|```$/gi, "");
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("AI 没有返回可用的邮件内容，请重试或换一个文本模型");
    let raw: Record<string, unknown>;
    try {
        raw = JSON.parse(body.slice(start, end + 1));
    } catch {
        throw new Error("AI 返回的内容格式不完整，请重试");
    }
    const str = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
    const list = <T>(value: unknown, map: (item: Record<string, unknown>) => T | undefined, max: number) =>
        (Array.isArray(value) ? value : [])
            .map((item) => (item && typeof item === "object" ? map(item as Record<string, unknown>) : undefined))
            .filter((item): item is T => Boolean(item))
            .slice(0, max);
    const draft: DraftCopy = {
        subject: str(raw.subject, 80),
        brand: str(raw.brand, 30),
        headline: str(raw.headline, 60),
        intro: str(raw.intro, 300),
        sections: list(raw.sections, (item) => (str(item.title, 40) ? { title: str(item.title, 40), body: str(item.body, 200) } : undefined), 4),
        priceRows: list(raw.priceRows, (item) => (str(item.name, 40) && str(item.price, 30) ? { name: str(item.name, 40), spec: str(item.spec, 40), price: str(item.price, 30) } : undefined), 6),
        priceNote: str(raw.priceNote, 120),
        ctas: list(
            raw.ctas,
            (item) => {
                const index = Number(item.linkIndex);
                return Number.isInteger(index) && index >= 0 && index < linkCount && str(item.text, 16) ? { text: str(item.text, 16), linkIndex: index } : undefined;
            },
            3,
        ),
        closing: str(raw.closing, 120),
        imagePrompt: str(raw.imagePrompt, 1000),
        videoPrompt: str(raw.videoPrompt, 1000),
    };
    if (!draft.subject || !draft.headline || !draft.intro) throw new Error("AI 返回的邮件缺少标题或正文，请重试");
    return draft;
}

async function publicAssetUrl(storageKey: string | undefined, kind: string) {
    const id = resourceIdFromStorageKey(storageKey);
    if (!id) throw new Error(`${kind}已生成，但没有保存为站内素材，无法放进邮件`);
    const { url } = await promotionAssetUrl(id);
    return new URL(url, window.location.origin).toString();
}

// 按所选模型的能力档案取时长、比例、清晰度等合法默认值，不沿用创作页的全局设置；横版优先。
function mediaConfig(config: AiConfig, model: string, capability: "image" | "video"): AiConfig {
    const defaults = resolveModelGenerationDefaults(config, model, capability, { size: "16:9", ...(capability === "image" ? { count: "1" } : {}) }, config);
    return { ...config, model, ...(capability === "image" ? { imageModel: model } : { videoModel: model }), ...defaults };
}

/** 视频模型能否只凭文字生成；只支持参考图/首帧的模型必须同时生成配图。 */
export function promotionVideoNeedsImage(config: AiConfig, model: string) {
    const operations = modelCapabilityConfigFor(config, model).video?.operations ?? [];
    return operations.length > 0 && !operations.includes("text_to_video");
}

function promotionVideoAcceptsImage(config: AiConfig, model: string) {
    const operations = modelCapabilityConfigFor(config, model).video?.operations ?? [];
    return operations.length === 0 || operations.includes("image_to_video") || operations.includes("reference_to_video");
}

export async function generatePromotionEmail(input: PromotionAiInput): Promise<{ subject: string; html: string; content: PromotionEmailContent }> {
    const keywords = input.keywords.trim();
    if (!keywords) throw new Error("请填写推广关键字");
    if (Array.from(keywords).length > 2000) throw new Error("关键字最多 2000 字");
    if (!input.links.length) throw new Error("请至少填写一个推广链接");
    if (!input.textModel) throw new Error("请选择文本模型");
    if (input.videoModel && !input.imageModel && promotionVideoNeedsImage(input.config, input.videoModel)) throw new Error("所选视频模型需要参考图，请同时勾选生成配图，或换一个支持文生视频的模型");
    const metadata = { source: "admin-promotion-email" };
    input.onStage?.("正在撰写文案");
    const copy = await runBackendGenerationTask({
        mode: "text",
        config: { ...input.config, model: input.textModel, textModel: input.textModel, taskWorkflowProvider: "model", systemPrompt: SYSTEM_PROMPT },
        prompt: JSON.stringify({ keywords, style: promotionStyles.find((item) => item.value === input.style)?.label, links: input.links.map((link, index) => ({ index, label: link.label, url: link.url })) }),
        metadata,
        signal: input.signal,
    });
    const draft = parseDraft(copy.text || "", input.links.length);
    let heroImage: PromotionEmailContent["heroImage"];
    let heroReference: ReferenceImage | undefined;
    let video: PromotionEmailContent["video"];
    if (input.imageModel) {
        input.onStage?.("正在生成配图");
        const image = await runBackendGenerationTask({
            mode: "image",
            config: mediaConfig(input.config, input.imageModel, "image"),
            prompt: draft.imagePrompt || `Clean, modern promotional banner illustration about: ${keywords}. No text.`,
            metadata,
            signal: input.signal,
        });
        const generated = image.images?.[0];
        heroImage = { src: await publicAssetUrl(generated?.storageKey, "配图"), alt: draft.headline };
        heroReference = { id: "promotion-hero", name: "主视觉配图", type: generated?.mimeType || "image/png", dataUrl: "", storageKey: generated?.storageKey, width: generated?.width, height: generated?.height };
    }
    if (input.videoModel) {
        input.onStage?.("正在生成视频（可能需要几分钟）");
        const clip = await runBackendGenerationTask({
            mode: "video",
            config: mediaConfig(input.config, input.videoModel, "video"),
            prompt: draft.videoPrompt || `A short, smooth product showcase video about: ${keywords}.`,
            // 有配图时让视频沿用同一画面（图生视频 / 参考生视频），邮件里的封面与视频一致。
            referenceImages: heroReference && promotionVideoAcceptsImage(input.config, input.videoModel) ? [heroReference] : undefined,
            metadata,
            signal: input.signal,
        });
        video = { url: await publicAssetUrl(clip.video?.storageKey, "视频"), label: "观看演示视频" };
    }
    const ctas = (draft.ctas.length ? draft.ctas : input.links.map((_, linkIndex) => ({ text: "了解详情", linkIndex }))).map((cta) => {
        const link = input.links[cta.linkIndex]!;
        return { text: cta.text, url: link.url, note: link.label };
    });
    const content: PromotionEmailContent = {
        brand: draft.brand || "图美 AI",
        headline: draft.headline,
        intro: draft.intro,
        heroImage,
        video,
        sections: draft.sections,
        priceRows: draft.priceRows,
        priceNote: draft.priceNote,
        ctas,
        closing: draft.closing,
    };
    return { subject: draft.subject, html: renderPromotionEmail(content), content };
}

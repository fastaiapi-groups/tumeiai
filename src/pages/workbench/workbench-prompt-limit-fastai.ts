// fastai: 提交前检查提示词字数。带首尾帧时很多模型的上限更低，超出时直接给「AI 精简」，不让任务提交后才失败。
import { canvasResourceMentionToken, type CanvasResourceReference } from "@/lib/canvas/canvas-resource-references";
import type { ModelCapabilityConfig } from "@/lib/model-capabilities";
import { openFailureAnalysis } from "@/stores/use-failure-analysis-fastai";

type Role = { kind: string; role?: string };

export function workbenchPromptLimit(kind: "image" | "video", profile: Pick<ModelCapabilityConfig, "image" | "video">, references: Role[]) {
    if (kind === "image") return profile.image?.references.promptMaxChars || 32000;
    const limits = profile.video?.references;
    const general = limits?.promptMaxChars || 8000;
    const framed = references.some((reference) => reference.kind === "image" && (reference.role === "first_frame" || reference.role === "last_frame"));
    return framed && limits?.framePromptMaxChars ? Math.min(general, limits.framePromptMaxChars) : general;
}

export function openPromptLimitDialog(input: { kind: "image" | "video"; prompt: string; submittedLength: number; limit: number; model?: string; references: CanvasResourceReference[]; onAdopt: (prompt: string) => void }) {
    openFailureAnalysis({
        kind: input.kind,
        prompt: input.prompt,
        error: `提示词最多 ${input.limit.toLocaleString("en-US")} 字（当前 ${input.submittedLength} 字），请精简后再提交。还没有提交，不会扣费。`,
        model: input.model,
        references: input.references.map((reference) => ({ token: canvasResourceMentionToken(reference), label: reference.label })),
        // 用户点的是「生成」，精简要另外计费，等用户确认再调用模型。
        autoStart: false,
        adoptLabel: "填入精简后的提示词",
        adoptHint: "应用后只更新画面描述，确认后再点生成",
        onAdopt: (prompt) => input.onAdopt(prompt),
    });
}

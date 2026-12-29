// fastai: 创作页失败卡片接到通用的失败分析弹窗。
import { FailureAnalysisButton } from "@/components/feedback/failure-analysis-button-fastai";
import { canvasResourceMentionToken } from "@/lib/canvas/canvas-resource-references";
import type { FailureAnalysisRequest } from "@/lib/failure-analysis-fastai";
import { modelDisplayName, type AiConfig } from "@/stores/use-config-store";
import { createFailureAnalysisBridge } from "@/stores/use-failure-analysis-fastai";

import type { CreationMessage } from "./creation-types";

const bridge = createFailureAnalysisBridge<string>();

export function CreationFailureAnalysisAction({ item }: { item: CreationMessage }) {
    const available = bridge.useAvailable();
    return available ? <FailureAnalysisButton error={item.error || "生成失败"} onOpen={() => bridge.open(item.id)} /> : null;
}

type Options = {
    messages: CreationMessage[] | undefined;
    busy: boolean;
    config: AiConfig;
    /** 用新提示词走原有的重新生成流程。 */
    regenerate: (item: CreationMessage, index: number, prompt: string) => void;
    /** 把提示词、素材和参数放回输入框，不提交。 */
    restore: (item: CreationMessage) => void;
};

export function useCreationFailureAnalysisFastai({ messages, busy, config, regenerate, restore }: Options) {
    bridge.useRegister((messageId) => {
        const index = messages?.findIndex((message) => message.id === messageId) ?? -1;
        const item = messages?.[index];
        const previous = messages?.[index - 1];
        if (!item || item.status !== "error" || previous?.role !== "user" || !previous.content) return null;
        const request = creationFailureRequest(item, previous, config, (prompt, options) => {
            if (busy) return "当前有内容正在提交，请稍后再采用。";
            if (options.regenerate) regenerate(item, index, prompt);
            else restore({ ...previous, content: prompt });
        });
        if (!request.canRegenerate) return request;
        return { ...request, onRetry: () => (busy ? "当前有内容正在提交，请稍后再试。" : regenerate(item, index, previous.content)) };
    });
}

export function creationFailureRequest(item: CreationMessage, previous: CreationMessage, config: AiConfig, onAdopt: FailureAnalysisRequest["onAdopt"]): FailureAnalysisRequest {
    const mode = item.mode || previous.mode || "text";
    const model = item.model || previous.model;
    const settings = previous.settings;
    return {
        kind: mode,
        prompt: previous.content,
        error: item.error || "生成失败",
        model: model ? modelDisplayName(config, model) : undefined,
        settings:
            settings && mode !== "text"
                ? [settings.ratio ? `画幅 ${settings.ratio}` : "", mode === "video" && settings.seconds ? `时长 ${settings.seconds} 秒` : "", mode === "video" && settings.videoQuality ? `清晰度 ${settings.videoQuality}` : ""].filter(Boolean)
                : undefined,
        references: previous.references?.map((reference) => ({ token: canvasResourceMentionToken(reference), label: reference.label })),
        referenceImageCount: previous.references?.filter((reference) => reference.kind === "image").length,
        adoptLabel: "应用到输入框",
        // 没有提交过的失败只能回到输入框，重新生成流程也不会直接提交。
        canRegenerate: Boolean(item.taskIds?.length),
        onAdopt,
    };
}

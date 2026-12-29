// fastai: 把画布节点接到通用的失败分析弹窗：找到真正写着提示词的节点，采用后写回，再走原有的重试流程。
import { App } from "antd";

import { buildNodeGenerationContext } from "@/components/canvas/canvas-node-generation";
import { canvasFailureAnalysisBridge, canvasNodeSupportsFailureAnalysis } from "@/components/canvas/canvas-failure-analysis-fastai";
import { findRetrySourceNode } from "@/lib/canvas/canvas-project-generation";
import { buildNodeMentionReferences, canvasResourceMentionToken, type CanvasResourceReference } from "@/lib/canvas/canvas-resource-references";
import { nodeGenerationPrompt } from "@/lib/canvas/generation-contract";
import type { FailureAnalysisKind, FailureAnalysisRequest } from "@/lib/failure-analysis-fastai";
import { loadPromptMentionedAssets } from "@/services/user-data-sync";
import { modelDisplayName, type AiConfig } from "@/stores/use-config-store";
import { CanvasNodeType, type CanvasConnection, type CanvasNodeData } from "@/types/canvas";

export type CanvasPromptTarget = {
    /** 重试时读取提示词的节点。 */
    source: CanvasNodeData;
    /** 实际要改的节点；提示词只有一个 @文本 引用时是那个文本节点。 */
    holder: CanvasNodeData;
    field: "prompt" | "content";
    prompt: string;
    references: CanvasResourceReference[];
};

/** 与 useCanvasGenerationRetry 的取值顺序一致，否则改了提示词重试时不会生效。 */
export function resolveCanvasPromptTarget(node: CanvasNodeData, nodes: CanvasNodeData[], connections: CanvasConnection[]): CanvasPromptTarget | null {
    const upstream = node.type === CanvasNodeType.Video && node.metadata?.videoReferenceMode ? null : findRetrySourceNode(node.id, nodes, connections);
    const source = upstream && nodeGenerationPrompt(upstream).trim() ? upstream : node;
    const prompt = nodeGenerationPrompt(source).trim();
    const references = buildNodeMentionReferences(source, nodes, connections);
    const mentioned = references.filter((reference) => reference.kind === "text" && reference.text?.trim() && (prompt.includes(canvasResourceMentionToken(reference)) || prompt.includes(`@${reference.label}`)));
    const remaining = references.reduce((value, reference) => value.split(canvasResourceMentionToken(reference)).join("").split(`@${reference.label}`).join(""), prompt);
    // 提示词只是“@文本1”时，要改的是文本节点里的正文。
    if (mentioned.length === 1 && !/[\p{L}\p{N}]/u.test(remaining)) {
        const holder = nodes.find((item) => item.id === mentioned[0]!.nodeId);
        const content = holder?.type === CanvasNodeType.Text ? holder.metadata?.content?.trim() : "";
        if (holder && content) return { source, holder, field: "content", prompt: content, references: references.filter((reference) => reference.nodeId !== holder.id) };
    }
    return prompt ? { source, holder: source, field: "prompt", prompt, references } : null;
}

type Options = {
    nodesRef: { current: CanvasNodeData[] };
    connectionsRef: { current: CanvasConnection[] };
    config: AiConfig;
    changePrompt: (nodeId: string, prompt: string) => boolean;
    changeContent: (nodeId: string, content: string) => void;
    retry: (node: CanvasNodeData) => void;
};

const NOT_WRITTEN = "提示词没有写入，节点可能已锁定或正被其他人编辑。请复制后手动修改。";

export function useCanvasFailureAnalysisFastai({ nodesRef, connectionsRef, config, changePrompt, changeContent, retry }: Options) {
    const { message } = App.useApp();
    canvasFailureAnalysisBridge.useRegister((nodeId): FailureAnalysisRequest | null => {
        const node = nodesRef.current.find((item) => item.id === nodeId);
        if (!node || node.metadata?.status !== "error" || !canvasNodeSupportsFailureAnalysis(node)) return null;
        const target = resolveCanvasPromptTarget(node, nodesRef.current, connectionsRef.current);
        const metadata = { ...target?.source.metadata, ...node.metadata };
        return {
            kind: analysisKind(node),
            prompt: target?.prompt || "",
            error: node.metadata.errorDetails,
            model: metadata.model ? modelDisplayName(config, metadata.model) : undefined,
            settings: [metadata.size ? `画幅 ${metadata.size}` : "", metadata.seconds ? `时长 ${metadata.seconds} 秒` : "", metadata.vquality ? `清晰度 ${metadata.vquality}` : ""].filter(Boolean),
            references: target?.references.map((reference) => ({ token: canvasResourceMentionToken(reference), label: reference.label, text: reference.kind === "text" ? reference.text : undefined })),
            referenceImageCount: target?.references.filter((reference) => reference.kind === "image").length,
            adoptHint: target && target.holder.id !== node.id ? `应用后会更新${target.field === "content" ? "文本" : "生成"}节点「${target.holder.title || "未命名"}」` : undefined,
            canRegenerate: Boolean(target) && !node.metadata.isBatchRoot,
            retryKey: node.id,
            onRetry: target && !node.metadata.isBatchRoot ? () => retry(node) : undefined,
            onAdopt: target
                ? async (prompt, { regenerate }) => {
                      if (target.holder.metadata?.locked) return NOT_WRITTEN;
                      if (target.field === "content") changeContent(target.holder.id, prompt);
                      else if (!changePrompt(target.holder.id, prompt)) return NOT_WRITTEN;
                      if (!(await waitForPrompt(nodesRef, target, prompt))) return NOT_WRITTEN;
                      if (!regenerate) {
                          message.success("已更新提示词");
                          return;
                      }
                      const latest = nodesRef.current.find((item) => item.id === nodeId);
                      if (!latest) return "节点已被删除，无法重新生成。";
                      retry(await retryNode(node, latest, target.source.id, nodesRef.current, connectionsRef.current));
                  }
                : undefined,
        };
    });
}

function analysisKind(node: CanvasNodeData): FailureAnalysisKind {
    if (node.type === CanvasNodeType.Config) return node.metadata?.generationMode || "image";
    return node.type === CanvasNodeType.Video ? "video" : node.type === CanvasNodeType.Audio ? "audio" : node.type === CanvasNodeType.Text ? "text" : "image";
}

/** 节点写入经过 React 状态，等 nodesRef 读到新内容再重试，否则提交的还是旧提示词。 */
async function waitForPrompt(nodesRef: Options["nodesRef"], target: CanvasPromptTarget, prompt: string) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
        const holder = nodesRef.current.find((item) => item.id === target.holder.id);
        if (!holder) return false;
        if ((target.field === "content" ? holder.metadata?.content || "" : nodeGenerationPrompt(holder)).trim() === prompt.trim()) return true;
        await new Promise((resolve) => window.setTimeout(resolve, 16));
    }
    return false;
}

/**
 * 重试沿用失败时的任务关联和参数，但清掉审核失败标记，否则会被当作“原样重试”拦下。
 * 图片重试优先读保存的完整提示词，这里按新内容重新拼一次。
 */
export async function retryNode(failed: CanvasNodeData, latest: CanvasNodeData, sourceId: string, nodes: CanvasNodeData[], connections: CanvasConnection[]): Promise<CanvasNodeData> {
    const metadata = { ...latest.metadata, taskId: failed.metadata?.taskId, attemptGroupId: failed.metadata?.attemptGroupId, errorDetails: undefined, generationErrorCode: undefined, failedPromptFingerprint: undefined };
    if (latest.type === CanvasNodeType.Image) {
        const source = nodes.find((item) => item.id === sourceId) || latest;
        const prompt = nodeGenerationPrompt(source);
        const assets = await loadPromptMentionedAssets(prompt);
        metadata.prompt = buildNodeGenerationContext(source.id, nodes, connections, prompt, assets).prompt;
    }
    return { ...latest, metadata };
}

// fastai: 画布失败节点的「AI 优化 / AI 分析」入口。只读画布没有登记处理函数，按钮不会出现。
import { FailureAnalysisButton } from "@/components/feedback/failure-analysis-button-fastai";
import { createFailureAnalysisBridge } from "@/stores/use-failure-analysis-fastai";
import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";

/** 传节点 ID：弹窗打开期间节点可能被改动，处理时按 ID 重新读取。 */
export const canvasFailureAnalysisBridge = createFailureAnalysisBridge<string>();

const PROMPT_NODE_TYPES = new Set<string>([CanvasNodeType.Image, CanvasNodeType.Video, CanvasNodeType.Audio, CanvasNodeType.Text, CanvasNodeType.Config]);

/** 拆层、放大、深度、表情编辑等处理节点不由用户提示词驱动，不提供优化入口。 */
export function canvasNodeSupportsFailureAnalysis(node: CanvasNodeData) {
    const metadata = node.metadata;
    if (!PROMPT_NODE_TYPES.has(node.type)) return false;
    return !(metadata?.layerDecomposition || metadata?.layerExtraction || metadata?.experimentalLayerPlan || metadata?.imageLayerWorkflow || metadata?.videoEnhance || metadata?.videoDepth || metadata?.emotionEdit);
}

export function CanvasFailureAnalysisAction({ node, primary = false }: { node: CanvasNodeData; primary?: boolean }) {
    const available = canvasFailureAnalysisBridge.useAvailable();
    if (!available || !canvasNodeSupportsFailureAnalysis(node)) return null;
    return <FailureAnalysisButton className={primary ? "canvas-gen-action is-primary" : "canvas-gen-action"} error={node.metadata?.errorDetails} onOpen={() => canvasFailureAnalysisBridge.open(node.id)} />;
}

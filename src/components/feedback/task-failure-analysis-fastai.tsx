// fastai: 任务记录（任务中心、工作台）接到通用的失败分析弹窗。
import { useEffect, useRef, useState } from "react";
import { App, Button } from "antd";
import { Sparkles } from "lucide-react";
import { useNavigate } from "react-router";

import { failureAnalysisLabel, triageFailure, type FailureAnalysisKind, type FailureAnalysisRequest } from "@/lib/failure-analysis-fastai";
import { renumberReferenceMentions, type FailureReferenceImage } from "@/lib/failure-reference-removal-fastai";
import { queryGenerationTask, type GenerationTask } from "@/services/api/task-center";
import { workbenchTaskSnapshot } from "@/pages/workbench/workbench-task-restore";
import { createFailureAnalysisBridge, openFailureAnalysis } from "@/stores/use-failure-analysis-fastai";
import { useUserStore } from "@/stores/use-user-store";

const workbenchBridge = createFailureAnalysisBridge<GenerationTask>();

function taskKind(task: GenerationTask): FailureAnalysisKind | null {
    const type = `${task.type} ${task.previewKind || ""}`.toLowerCase();
    return type.includes("video") ? "video" : type.includes("image") ? "image" : type.includes("audio") ? "audio" : type.includes("text") ? "text" : null;
}

/** 有提示词、确认失败、作品没有生成的任务才提供分析。 */
export function taskFailureRequest(task: GenerationTask, model?: string): FailureAnalysisRequest | null {
    const kind = taskKind(task);
    if (!kind || task.status !== "failed" || task.mediaStage || task.canRecoverMedia || !task.prompt?.trim()) return null;
    return { kind, prompt: task.prompt, error: task.error, model, referenceImageCount: taskReferenceImageCount(task), retryKey: task.id };
}

/** 列表接口不带 inputJson，读过任务详情后才有数量。 */
function taskReferenceImageCount(task: GenerationTask) {
    try {
        const input = JSON.parse(task.inputJson || "{}") as { referenceImages?: unknown; metadata?: { workbench?: { references?: Array<{ kind?: string }> } } };
        if (Array.isArray(input.referenceImages) && input.referenceImages.length) return input.referenceImages.length;
        const references = input.metadata?.workbench?.references;
        return Array.isArray(references) ? references.filter((reference) => reference?.kind === "image").length : 0;
    } catch {
        return 0;
    }
}

/** 任务列表里的提示词只有前 500 字，分析前必须换成详情里的完整内容，否则改写会丢掉后半段。 */
export async function withFullPrompt(task: GenerationTask, queryTask: (id: string) => Promise<GenerationTask> = queryGenerationTask): Promise<GenerationTask> {
    const detail = await queryTask(task.id);
    return { ...task, prompt: detail.prompt, inputJson: detail.inputJson };
}

function TaskButton({ task, size, onOpen }: { task: GenerationTask; size?: "small"; onOpen: (task: GenerationTask) => void }) {
    const { message } = App.useApp();
    const [loading, setLoading] = useState(false);
    const triage = taskFailureRequest(task) && triageFailure(task.error);
    if (!triage) return null;
    const open = async () => {
        setLoading(true);
        try {
            onOpen(await withFullPrompt(task));
        } catch {
            message.error("提示词读取失败，请稍后重试。");
        } finally {
            setLoading(false);
        }
    };
    return (
        <Button size={size} icon={<Sparkles className="size-4" />} loading={loading} onClick={() => void open()}>
            {failureAnalysisLabel(triage)}
        </Button>
    );
}

/** 工作台能移除的参考图：首尾帧和工具必填槽位里的素材不列出来。 */
export function removableTaskImages(task: GenerationTask): FailureReferenceImage[] {
    return (workbenchTaskSnapshot(task)?.references || []).flatMap((reference, index) =>
        reference.kind === "image" && !reference.slotKey && (reference.role || "reference") === "reference" ? [{ ordinal: index + 1, resourceId: reference.resourceId }] : [],
    );
}

/** 任务中心应用后要跳到工作台再填入，跨页面暂存一次。 */
let pendingAdoption: { task: GenerationTask; prompt: string; removed: number[] } | null = null;

/** 任务中心没有输入框：工作台的任务带着优化后的提示词回工作台，其他任务只提供复制。 */
export function TaskFailureAnalysisButton({ task, modelName }: { task: GenerationTask; modelName?: string }) {
    const navigate = useNavigate();
    const features = useUserStore((state) => state.features);
    return (
        <TaskButton
            task={task}
            onOpen={(full) => {
                const request = taskFailureRequest(full, modelName);
                if (!request) return;
                const kind = workbenchTaskSnapshot(full)?.kind;
                const enabled = kind === "image" ? features.imageWorkbenchEnabled : kind === "video" && features.videoWorkbenchEnabled;
                openFailureAnalysis(
                    enabled
                        ? {
                              ...request,
                              referenceImages: removableTaskImages(full),
                              adoptLabel: "一键应用",
                              adoptHint: `应用后打开${kind === "image" ? "图片" : "视频"}工作台，恢复参数和素材，确认后再点生成`,
                              onAdopt: (prompt, { removedReferences = [] }) => {
                                  pendingAdoption = { task: full, prompt: renumberReferenceMentions(prompt, removedReferences), removed: removedReferences };
                                  navigate(`/toolbox/${kind}`);
                              },
                          }
                        : { ...request, adoptHint: "复制后到原来的页面使用；画布和创作页的失败卡片上可以一键应用" },
                );
            }}
        />
    );
}

export function WorkbenchFailureAnalysisButton({ task }: { task: GenerationTask }) {
    const available = workbenchBridge.useAvailable();
    return available ? <TaskButton task={task} size="small" onOpen={(full) => workbenchBridge.open(full)} /> : null;
}

/** adopt 负责恢复这次任务的参数和素材、移除用户确认的参考图，再填入新提示词；ready 表示模型和工具已加载，可以恢复。 */
export function useWorkbenchFailureAnalysisFastai(adopt: (task: GenerationTask, prompt: string, removed: number[]) => Promise<void | string>, ready: boolean, retry?: (task: GenerationTask) => Promise<boolean>) {
    const adoptRef = useRef(adopt);
    useEffect(() => {
        adoptRef.current = adopt;
    });
    useEffect(() => {
        if (!ready || !pendingAdoption) return;
        const { task, prompt, removed } = pendingAdoption;
        pendingAdoption = null;
        void adoptRef.current(task, prompt, removed);
    }, [ready]);
    workbenchBridge.useRegister((task) => {
        const request = taskFailureRequest(task);
        return (
            request && {
                ...request,
                referenceImages: removableTaskImages(task),
                adoptLabel: "一键应用",
                adoptHint: "应用后会恢复这次的参数和素材，确认后再点生成",
                onRetry: retry && (async () => ((await retry(task)) ? undefined : "没有重新提交成功，请稍后再试。")),
                onAdopt: (prompt, { removedReferences = [] }) => adopt(task, renumberReferenceMentions(prompt, removedReferences), removedReferences),
            }
        );
    });
}

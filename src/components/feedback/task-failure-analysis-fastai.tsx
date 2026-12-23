// fastai: 任务记录（任务中心、工作台）接到通用的失败分析弹窗。
import { Button } from "antd";
import { Sparkles } from "lucide-react";

import { failureAnalysisLabel, triageFailure, type FailureAnalysisKind, type FailureAnalysisRequest } from "@/lib/failure-analysis-fastai";
import type { GenerationTask } from "@/services/api/task-center";
import { createFailureAnalysisBridge, openFailureAnalysis } from "@/stores/use-failure-analysis-fastai";

const workbenchBridge = createFailureAnalysisBridge<GenerationTask>();

function taskKind(task: GenerationTask): FailureAnalysisKind | null {
    const type = `${task.type} ${task.previewKind || ""}`.toLowerCase();
    return type.includes("video") ? "video" : type.includes("image") ? "image" : type.includes("audio") ? "audio" : type.includes("text") ? "text" : null;
}

/** 有提示词、确认失败、作品没有生成的任务才提供分析。 */
export function taskFailureRequest(task: GenerationTask, model?: string): FailureAnalysisRequest | null {
    const kind = taskKind(task);
    if (!kind || task.status !== "failed" || task.mediaStage || task.canRecoverMedia || !task.prompt?.trim()) return null;
    return { kind, prompt: task.prompt, error: task.error, model };
}

function TaskButton({ task, size, onOpen }: { task: GenerationTask; size?: "small"; onOpen: () => void }) {
    const triage = taskFailureRequest(task) && triageFailure(task.error);
    if (!triage) return null;
    return (
        <Button size={size} icon={<Sparkles className="size-4" />} onClick={onOpen}>
            {failureAnalysisLabel(triage)}
        </Button>
    );
}

/** 任务中心没有可编辑的输入框，弹窗只提供复制。 */
export function TaskFailureAnalysisButton({ task, modelName }: { task: GenerationTask; modelName?: string }) {
    return (
        <TaskButton
            task={task}
            onOpen={() => {
                const request = taskFailureRequest(task, modelName);
                if (request) openFailureAnalysis(request);
            }}
        />
    );
}

export function WorkbenchFailureAnalysisButton({ task }: { task: GenerationTask }) {
    const available = workbenchBridge.useAvailable();
    return available ? <TaskButton task={task} size="small" onOpen={() => workbenchBridge.open(task)} /> : null;
}

/** adopt 负责恢复这次任务的参数和素材，再填入新提示词。 */
export function useWorkbenchFailureAnalysisFastai(adopt: (task: GenerationTask, prompt: string) => Promise<void | string>) {
    workbenchBridge.useRegister((task) => {
        const request = taskFailureRequest(task);
        return request && { ...request, adoptLabel: "填入输入框", adoptHint: "采用后会恢复这次的参数和素材，确认后再点生成", onAdopt: (prompt) => adopt(task, prompt) };
    });
}

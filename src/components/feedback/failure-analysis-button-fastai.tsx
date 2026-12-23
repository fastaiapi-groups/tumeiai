// fastai: 失败卡片上的「AI 优化 / AI 分析」按钮。样式跟随所在卡片，由 className 或外层选择器决定。
import type { MouseEvent, SyntheticEvent } from "react";
import { Sparkles } from "lucide-react";

import { failureAnalysisLabel, triageFailure } from "@/lib/failure-analysis-fastai";

type FailureAnalysisButtonProps = { error: unknown; onOpen: () => void; className?: string; showIcon?: boolean };

const stop = (event: SyntheticEvent) => event.stopPropagation();

/** 费用待核对或作品可能已生成时不渲染，避免引导用户重复生成。 */
export function FailureAnalysisButton({ error, onOpen, className, showIcon = true }: FailureAnalysisButtonProps) {
    const triage = triageFailure(error);
    if (!triage) return null;
    return (
        <button
            type="button"
            className={className}
            onMouseDown={stop}
            onPointerDown={stop}
            onClick={(event: MouseEvent) => {
                event.stopPropagation();
                onOpen();
            }}
        >
            {showIcon ? <Sparkles aria-hidden="true" /> : null}
            {failureAnalysisLabel(triage)}
        </button>
    );
}

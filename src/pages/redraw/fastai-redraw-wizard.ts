// fastai: 转绘详情页的 5 步向导：引擎步骤归到哪一步、每一步有哪些页签、打开项目时停在哪一步。
import type { RedrawMode, RedrawProject, RedrawStep, RedrawStepStatus } from "@/services/api/redraw-fastai";

export type RedrawWizardStep = { key: string; title: string; tabs: Record<RedrawMode, string[]>; engine: string[] };

export const REDRAW_WIZARD: RedrawWizardStep[] = [
    { key: "import", title: "导入与切分", tabs: { localized: ["shots"], precise: ["shots"] }, engine: ["import", "audio", "asr", "split", "clips", "analyze", "precise_grid"] },
    { key: "lines", title: "画面与台词", tabs: { localized: ["lines", "assets"], precise: ["lines", "local", "assets"] }, engine: ["writeback", "uncertain", "normalize", "confirm_dialogue"] },
    {
        key: "script",
        title: "剧本与角色",
        tabs: { localized: ["cast", "script", "designs"], precise: ["designs", "grid"] },
        engine: ["cast_table", "costume", "segment_script", "script_review", "confirm_cast", "design_images", "precise_design", "grid_redraw"],
    },
    { key: "videos", title: "分镜与成片", tabs: { localized: ["videos"], precise: ["videos"] }, engine: ["storyboard", "video", "visual_script", "precise_video"] },
    { key: "final", title: "导出成片", tabs: { localized: ["final", "book"], precise: ["final"] }, engine: ["export", "subtitles", "precise_export"] },
];

/** 不属于任何一步的页签：放在「运行记录」抽屉里。 */
export const REDRAW_RECORD_TABS = ["log", "calls"];

/** 一步里的页签；「改名与翻译」只有画风宫格版有。 */
export function redrawStepTabs(step: RedrawWizardStep, mode: RedrawMode, gridStyle?: boolean) {
    return step.tabs[mode].filter((tab) => tab !== "local" || gridStyle);
}

export function redrawWizardTabs(mode: RedrawMode, gridStyle?: boolean) {
    return [...REDRAW_WIZARD.flatMap((step) => redrawStepTabs(step, mode, gridStyle)), ...REDRAW_RECORD_TABS];
}

export function redrawWizardIndexOfTab(mode: RedrawMode, tab: string) {
    return REDRAW_WIZARD.findIndex((step) => step.tabs[mode].includes(tab));
}

/** 这一步包含的引擎步骤；没归类的归到前一个步骤所在的那一步，新增引擎步骤时不会漏显示。 */
export function redrawWizardEngineSteps(project: Pick<RedrawProject, "steps">, index: number): RedrawStep[] {
    let last = 0;
    return project.steps.filter((step) => {
        const found = REDRAW_WIZARD.findIndex((item) => item.engine.includes(step.name));
        if (found >= 0) last = found;
        return last === index;
    });
}

/** 一步的总状态：先看要用户处理的，再看失败、进行中、需要重做，全部做完才算完成。 */
export function redrawWizardStatus(steps: RedrawStep[]): RedrawStepStatus {
    for (const status of ["failed", "waiting_user", "running", "stale"] as RedrawStepStatus[]) {
        if (steps.some((step) => step.status === status)) return status;
    }
    if (steps.length && steps.every((step) => step.status === "done" || step.status === "skipped")) return "done";
    return "pending";
}

/** 打开项目时停在第一个还没做完的步骤，全部做完停在导出。 */
export function redrawWizardCurrent(project: Pick<RedrawProject, "steps">) {
    const index = REDRAW_WIZARD.findIndex((_, i) => redrawWizardStatus(redrawWizardEngineSteps(project, i)) !== "done");
    return index < 0 ? REDRAW_WIZARD.length - 1 : index;
}

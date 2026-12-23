// fastai: 转绘引擎页面共用的文案与小工具。
import type { DramaModelChoice } from "@/services/api/drama";
import type { RedrawLine, RedrawProject, RedrawShot, RedrawStatus, RedrawStepStatus } from "@/services/api/redraw-fastai";

export const REDRAW_STATUS_LABEL: Record<RedrawStatus, string> = {
    draft: "未开始",
    queued: "排队中",
    running: "处理中",
    paused: "已暂停",
    waiting_user: "等你确认",
    succeeded: "已完成",
    failed: "失败",
    cancelled: "已取消",
};

export const REDRAW_STEP_LABEL: Record<RedrawStepStatus, string> = {
    pending: "未开始",
    running: "进行中",
    done: "完成",
    failed: "失败",
    skipped: "已跳过",
    stale: "需要重做",
    waiting_user: "等你确认",
};

export function redrawStatusColor(status: RedrawStatus | RedrawStepStatus) {
    switch (status) {
        case "succeeded":
        case "done":
            return "success";
        case "running":
        case "queued":
            return "processing";
        case "failed":
            return "error";
        case "waiting_user":
        case "stale":
            return "warning";
        default:
            // 不给颜色：本项目主题下 color="default" 会渲染成实心黑底。
            return undefined;
    }
}

export function redrawModelKey(choice?: DramaModelChoice) {
    // 没选模型时后端给的是空对象。
    if (!choice || (!choice.logicalModelId && !choice.channelId)) return "";
    return choice.logicalModelId ? `l:${choice.logicalModelId}` : `c:${choice.channelId}:${choice.modelKey}`;
}

export function formatRedrawDuration(ms: number) {
    if (!ms) return "-";
    const total = Math.round(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export function formatRedrawTime(sec: number) {
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return `${String(m).padStart(2, "0")}:${s.toFixed(1).padStart(4, "0")}`;
}

export const DIFF_LABEL: Record<string, { text: string; color: string }> = {
    fixed: { text: "已修改", color: "blue" },
    added: { text: "补充", color: "green" },
    asr_only: { text: "仅识别", color: "orange" },
};

/** 说话人下拉的值：c:<资产 key> 表示角色，其余是说话人类型。 */
export function speakerValue(line: RedrawLine) {
    return line.speakerType === "character" && line.characterId ? `c:${line.characterId}` : line.speakerType;
}

export function applySpeakerValue(line: RedrawLine, value: string): RedrawLine {
    if (value.startsWith("c:")) return { ...line, speakerType: "character", characterId: value.slice(2), voiceName: undefined };
    return { ...line, speakerType: value as RedrawLine["speakerType"], characterId: undefined, voiceName: value === "voice" ? line.voiceName || "画外音" : undefined };
}

export function downloadText(name: string, text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/x-subrip;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type RedrawActFn = (fn: () => Promise<RedrawProject | unknown>, done?: string) => Promise<boolean>;
export type RedrawPanelProps = { project: RedrawProject; busy: boolean; act: RedrawActFn };

export function redrawErrorText(error: unknown, fallback = "操作失败") {
    return error instanceof Error ? error.message : fallback;
}

/** 镜头下标列表转成给人看的编号。 */
export function redrawShotNumbers(shots: number[]) {
    return shots.map((idx) => idx + 1).join("、");
}

/** 剧本和分镜里用 c1、c2 指角色，给人看时换成名字。 */
export function redrawCastNamer(project: RedrawProject) {
    const names = new Map(project.creative?.cast?.characters.map((item) => [item.id, item.name]));
    return (text?: string) => (text ?? "").replace(/c\d+/g, (id) => names.get(id) ?? id);
}

/** 镜头视频已经在生成（或排着队），只是还没出来。 */
export function redrawShotRendering(project: RedrawProject, shot: RedrawShot) {
    if (shot.videoState !== "" || project.status !== "running") return false;
    const focus = project.creative?.focus;
    return project.steps.some((step) => step.name === "video" && step.status === "running") && (!focus?.length || focus.includes(shot.id));
}

const LANGUAGE_LABEL: Record<string, string> = { zh: "中文", en: "英语", ja: "日语", ko: "韩语", de: "德语", fr: "法语", es: "西班牙语", pt: "葡萄牙语", yue: "粤语", id: "印尼语", th: "泰语", vi: "越南语", ar: "阿拉伯语" };

export const redrawLanguageLabel = (language: string) => LANGUAGE_LABEL[language] ?? language;

/** 一句话的字数：中日韩泰按字，其它按空格分词。和后端 redraw.SpeechUnits 同一套算法。 */
export function redrawSpeechUnits(text: string, language: string) {
    if (["", "zh", "yue", "ja", "ko", "th"].includes(language)) return (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
    return text.trim().split(/\s+/).filter(Boolean).length;
}

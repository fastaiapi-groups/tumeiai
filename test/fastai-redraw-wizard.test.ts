import { describe, expect, test } from "bun:test";

import { redrawLinesToText, redrawTextToLines } from "../src/pages/redraw/fastai-redraw-lines-text";
import { redrawSpeechUnits } from "../src/pages/redraw/fastai-redraw-shared";
import { REDRAW_WIZARD, redrawWizardCurrent, redrawWizardEngineSteps, redrawWizardIndexOfTab, redrawWizardStatus, redrawWizardTabs } from "../src/pages/redraw/fastai-redraw-wizard";
import type { RedrawAsset, RedrawLine, RedrawStep, RedrawStepStatus } from "../src/services/api/redraw-fastai";

const step = (name: string, status: RedrawStepStatus): RedrawStep => ({ name, title: name, scope: "episode", inputs: [], status });
const line = (no: string, text: string, patch: Partial<RedrawLine> = {}): RedrawLine => ({ no, shot: 0, start: 0, end: 1, speakerType: "character", characterId: "c1", text, textSource: "asr", diff: "same", ...patch });
const characters = [
    { key: "c1", name: "林晚" },
    { key: "c2", name: "顾沉" },
] as RedrawAsset[];

describe("转绘 5 步向导", () => {
    test("停在第一个没做完的步骤，全部做完停在导出", () => {
        const steps = [step("import", "done"), step("confirm_dialogue", "waiting_user"), step("cast_table", "pending"), step("video", "pending"), step("export", "pending")];
        expect(redrawWizardCurrent({ steps })).toBe(1);
        expect(redrawWizardCurrent({ steps: steps.map((item) => ({ ...item, status: "done" as const })) })).toBe(REDRAW_WIZARD.length - 1);
    });

    test("没归类的引擎步骤跟着前一个步骤显示", () => {
        const steps = [step("import", "done"), step("video", "done"), step("brand_new", "failed")];
        expect(redrawWizardEngineSteps({ steps }, 3).map((item) => item.name)).toEqual(["video", "brand_new"]);
        expect(redrawWizardStatus(redrawWizardEngineSteps({ steps }, 3))).toBe("failed");
    });

    test("助手能跳的旧页签都还在", () => {
        for (const tab of ["lines", "assets", "shots", "cast", "videos", "final", "book", "log", "calls"]) expect(redrawWizardTabs("localized")).toContain(tab);
        for (const tab of ["lines", "assets", "shots", "grid", "videos", "final", "log", "calls"]) expect(redrawWizardTabs("precise")).toContain(tab);
        expect(redrawWizardIndexOfTab("localized", "videos")).toBe(3);
    });

    test("「改名与翻译」只有画风宫格版有", () => {
        expect(redrawWizardTabs("precise")).not.toContain("local");
        expect(redrawWizardTabs("localized", true)).not.toContain("local");
        expect(redrawWizardTabs("precise", true)).toContain("local");
    });

    test("译文字数和后端算法一致：中日韩按字，其它按词", () => {
        expect(redrawSpeechUnits("你好，world 1！", "zh")).toBe(8);
        expect(redrawSpeechUnits("  Hei left,  already ", "en")).toBe(3);
        expect(redrawSpeechUnits("", "en")).toBe(0);
    });
});

describe("台词整段编辑", () => {
    const base = [line("L1", "你来了"), line("L2", "天黑了", { speakerType: "narrator", characterId: undefined }), line("L3", "喂", { speakerType: "voice", characterId: undefined, voiceName: "电话" })];

    test("原样转回来不产生改动", () => {
        const result = redrawTextToLines(redrawLinesToText(base, characters), base, characters);
        expect(result).toEqual({ lines: base, problems: [] });
    });

    test("改字、换人、删行", () => {
        const result = redrawTextToLines("L1 顾沉：你终于来了：真慢\nL3 画外音·电话：喂？", base, characters);
        expect(result.problems).toEqual([]);
        expect(result.lines.map((item) => [item.no, item.characterId, item.text])).toEqual([
            ["L1", "c2", "你终于来了：真慢"],
            ["L3", undefined, "喂？"],
        ]);
    });

    test("看不懂的行说明是哪一行", () => {
        const result = redrawTextToLines("L1 路人甲：好\nL1 林晚：好\n没有编号\nL2 旁白：", base, characters);
        expect(result.problems).toHaveLength(4);
        expect(result.problems[0]).toContain("第 1 行");
    });
});

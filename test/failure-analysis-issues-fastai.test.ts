import { beforeEach, describe, expect, test } from "bun:test";

import { canCondense, condenseTarget, defaultRewriteMode, failureAnalysisMessages, failureAnalysisTool, parseFailureAnalysis, promptLimitFromReason, triageFailure } from "../src/lib/failure-analysis-fastai";
import { diffPrompt, promptChangeListText } from "../src/lib/failure-prompt-diff-fastai";
import { PUBLIC_ERROR } from "../src/lib/generation-error-fastai";
import { workbenchPromptLimit } from "../src/pages/workbench/workbench-prompt-limit-fastai";
import { rememberRetriedFailure, wasFailureRetried } from "../src/stores/use-failure-analysis-fastai";

const AUDIO = "输出结果音频未通过内容审核，请处理后重试";
const IMAGE = "图片素材审核未通过，请处理后重试";
const DURATION = "提示词时长和输入时长不统一，请处理后重试";
const PERSON = "输入素材疑似包含公众人物，请处理后重试";

describe("失败细分", () => {
    test("线上出现过的文案都归到对应的处理方式", () => {
        const cases: Array<[string, string, string | undefined, boolean]> = [
            [AUDIO, "prompt", "audio", true],
            [IMAGE, "input", "image", false],
            [PERSON, "prompt", "person", false],
            ["输出视频包含公众人物，请处理后重试", "prompt", "person", false],
            ["输出结果疑似版权不合规，请处理后重试", "prompt", "content", false],
            ["提示词或生成内容触发内容安全审核（违规），请修改后重试", "prompt", "content", false],
            ["生成结果未通过审核，未说明具体触发的规则，请修改提示词或参考素材后重试。", "prompt", "content", false],
            [PUBLIC_ERROR.moderation, "prompt", "content", false],
            [DURATION, "input", "duration", true],
            ["提示词最多 15,000 字（当前 15986 字）", "prompt", "too_long", false],
            ["首尾帧模式提示词过长，请精简后重试。", "prompt", "too_long", false],
            ["无法生成，请重试。当前渲染算力波动或长视频生成超时，本次未扣费，请直接重新提交；若多次失败可适当缩短时长或调整素材。", "service", undefined, false],
            ["当前生成资源不足，本单未生成、未扣费，请稍后重试。", "service", undefined, false],
            ["任务超过处理时限，未能交付成片，请重新提交。", "service", undefined, false],
            ["请求参数或参考素材不符合所选模型的要求，请检查素材数量、格式、尺寸、时长及生成参数。", "input", undefined, false],
            ["图片内容无效，或格式不支持。支持PNG、JPEG、GIF；图片链接还支持静态WEBP和TIFF。", "input", undefined, false],
            ["生成失败，请重试", "unknown", undefined, true],
        ];
        for (const [reason, category, issue, retryFirst] of cases) {
            const triage = triageFailure(reason)!;
            expect([reason, triage.category, triage.issue, Boolean(triage.retryFirst)]).toEqual([reason, category, issue, retryFirst]);
        }
    });

    test("声音审核发生在成片之后，不提示减图", () => {
        expect(triageFailure(AUDIO, 50)).toMatchObject({ category: "prompt", issue: "audio" });
        expect(triageFailure(PUBLIC_ERROR.moderation, 44)?.advice.join()).toContain("44 张");
    });

    test("读出被超过的字数上限", () => {
        const both = "提示词须为非空文本，普通参考模式最多15000字符，首尾帧模式最多5000字符。";
        expect(promptLimitFromReason(both, 16000)).toBe(15000);
        expect(promptLimitFromReason(both, 9000)).toBe(5000);
        expect(triageFailure("提示词最多 15,000 字（当前 15986 字）", 0, 15986)?.limitChars).toBe(15000);
    });

    test("改法：声音只改台词，超长直接精简，图片审核不改提示词", () => {
        const long = "镜头。".repeat(4000);
        expect(defaultRewriteMode(long, triageFailure(AUDIO), true)).toBe("dialogue");
        expect(canCondense(long, triageFailure(AUDIO))).toBe(false);
        expect(canCondense(long, triageFailure(IMAGE))).toBe(false);
        const tooLong = triageFailure("提示词最多 5,000 字", 0, long.length)!;
        expect(defaultRewriteMode(long, tooLong, false)).toBe("condense");
        expect(condenseTarget(long.length, tooLong)).toBe(4500);
        expect(condenseTarget(10000, triageFailure(PUBLIC_ERROR.moderation))).toBe(6000);
    });
});

describe("声音审核只改台词", () => {
    const prompt = "镜头1 他推开门，大喊滚出去。\nA｜男甲：<d>[中文]滚出去！</d>\nB｜女乙：<d>[中文]好的。</d>";

    test("要求返回片段并使用台词规则", () => {
        expect(Object.keys(failureAnalysisTool(prompt, "dialogue").function.parameters.properties)).toContain("edits");
        const system = failureAnalysisMessages({ kind: "video", prompt, error: AUDIO }, triageFailure(AUDIO)!, "dialogue")[0]!.content;
        expect(system).toContain("只改台词");
        expect(system).not.toContain("专项优化");
    });

    test("画面描述即使被模型改到也不生效，台词标记不会被破坏", () => {
        const edits = [
            { find: "滚出去", replace: "请你离开", reason: "语气较冲" },
            { find: "推开门", replace: "走进来", reason: "" },
            { find: "好的。", replace: "<d>行</d>", reason: "" },
        ];
        const result = parseFailureAnalysis(JSON.stringify({ cause: "c", edits }), prompt, "dialogue")!;
        expect(result.optimizedPrompt).toBe(prompt.replace("[中文]滚出去", "[中文]请你离开"));
        expect(result.skipped).toBe(2);
        expect(result.reasons).toEqual([{ find: "滚出去", reason: "语气较冲" }]);
    });

    test("没有台词标记时仍可以改", () => {
        expect(parseFailureAnalysis(JSON.stringify({ cause: "c", edits: [{ find: "滚", replace: "走", reason: "" }] }), "他说：“滚”", "dialogue")!.optimizedPrompt).toBe("他说：“走”");
    });
});

describe("改动对照", () => {
    test("列出每句台词的原文、新文和说话人", () => {
        const before = "【对白】\nA｜男甲：<d>[English]Give that to me.</d>\nB｜女乙：<d>[English]Okay.</d>\n镜头2 她后退。";
        const after = "【对白】\nA｜男甲：<d>[English]Could you hand me that?</d>\nB｜女乙：<d>[English]Okay.</d>\n镜头2 她慢慢后退。";
        const { changes, parts } = diffPrompt(before, after);
        expect(changes.map(({ dialogue, label, before: old, after: next }) => ({ dialogue, label, old, next }))).toEqual([
            { dialogue: true, label: "A｜男甲", old: "Give that to me.", next: "Could you hand me that?" },
            { dialogue: false, label: "镜头2", old: "镜头2 她后退。", next: "镜头2 她慢慢后退。" },
        ]);
        const join = (skip: string) => parts.flatMap((part) => (part.type === skip ? [] : [part.text])).join("");
        expect(join("del")).toBe(after);
        expect(join("add")).toBe(before);
        expect(parts).toContainEqual({ type: "add", text: "慢慢" });
        expect(promptChangeListText(changes)).toContain("1. 台词｜A｜男甲\n原：Give that to me.\n改：Could you hand me that?");
    });

    test("整体精简后台词仍按顺序对应，删掉的描述保留在全文里", () => {
        const before = "说明一。说明二。\n甲：<d>[中文]你滚！</d>\n说明三。\n乙：<d>[中文]我走。</d>";
        const after = "说明。\n甲：<d>[中文]你走吧。</d>\n乙：<d>[中文]我走。</d>";
        const { changes, parts } = diffPrompt(before, after);
        expect(changes.filter((change) => change.dialogue).map((change) => [change.before, change.after])).toEqual([["你滚！", "你走吧。"]]);
        expect(parts.flatMap((part) => (part.type === "add" ? [] : [part.text])).join("")).toBe(before);
        expect(parts.flatMap((part) => (part.type === "del" ? [] : [part.text])).join("")).toBe(after);
    });

    test("只隔空格的改动并成一处，台词标记不算改动", () => {
        const { parts } = diffPrompt("甲：<d>[English]You changed sides fast, my old friend.</d>", "甲：<d>[English]You came around fast, my old friend.</d>");
        expect(parts.filter((part) => part.type !== "same")).toEqual([
            { type: "del", text: "changed sides" },
            { type: "add", text: "came around" },
        ]);
    });

    test("没有改动时为空，长提示词能很快算完", () => {
        expect(diffPrompt("一样", "一样").changes).toEqual([]);
        const long = Array.from({ length: 2500 }, (_, index) => `第${index}句描述灯光。`).join("");
        const started = performance.now();
        expect(diffPrompt(long, long.replace("第1200句描述灯光", "第1200句描述阴影")).changes).toHaveLength(1);
        diffPrompt(long, long.replaceAll("灯光", "月色"));
        expect(performance.now() - started).toBeLessThan(1500);
    });
});

describe("提交前字数检查", () => {
    const profile = { video: { references: { promptMaxChars: 15000, framePromptMaxChars: 5000 } } } as never;
    test("带首尾帧时用更低的上限", () => {
        expect(workbenchPromptLimit("video", profile, [{ kind: "image", role: "reference" }])).toBe(15000);
        expect(workbenchPromptLimit("video", profile, [{ kind: "image", role: "last_frame" }])).toBe(5000);
        expect(workbenchPromptLimit("video", {} as never, [])).toBe(8000);
    });
});

describe("已经原样重试过", () => {
    beforeEach(() => {
        const values = new Map<string, string>();
        const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };
        (globalThis as { window?: unknown }).window = Object.assign((globalThis as { window?: object }).window || {}, { localStorage: storage });
    });

    test("同一条任务再次出现同样的失败才算，换了失败原因重新判断", () => {
        rememberRetriedFailure({ error: AUDIO, retryKey: "t1" });
        expect(wasFailureRetried({ error: AUDIO, retryKey: "t1", prompt: "x" })).toBe(true);
        expect(wasFailureRetried({ error: DURATION, retryKey: "t1" })).toBe(false);
        expect(wasFailureRetried({ error: AUDIO, retryKey: "t2" })).toBe(false);
        rememberRetriedFailure({ error: PUBLIC_ERROR.busy, retryKey: "t3" });
        expect(wasFailureRetried({ error: PUBLIC_ERROR.busy, retryKey: "t3" })).toBe(false);
    });
});

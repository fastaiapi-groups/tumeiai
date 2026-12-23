import { describe, expect, test } from "bun:test";

import { displayFailurePrompt, failureAnalysisLabel, failureAnalysisMessages, failureAnalysisTool, missingPromptMarks, parseFailureAnalysis, restoreFailurePrompt, triageFailure } from "../src/lib/failure-analysis-fastai";
import { FAILURE_ANALYSIS_TEXT_MODEL, failureAnalysisTextModel } from "../src/lib/failure-analysis-model-fastai";
import { PUBLIC_ERROR } from "../src/lib/generation-error-fastai";
import { resolveCanvasPromptTarget, retryNode } from "../src/pages/canvas/use-canvas-failure-analysis-fastai";
import { creationFailureRequest } from "../src/pages/create/creation-failure-analysis-fastai";
import { taskFailureRequest, withFullPrompt } from "../src/components/feedback/task-failure-analysis-fastai";
import { unchangedModeratedPrompt } from "../src/lib/generation-error";
import { defaultConfig } from "../src/stores/use-config-store";
import type { CreationMessage } from "../src/pages/create/creation-types";
import type { GenerationTask } from "../src/services/api/task-center";
import { CanvasNodeType, type CanvasNodeData } from "../src/types/canvas";

describe("失败归类", () => {
    test("审核和提示词过长归为提示词问题", () => {
        for (const error of [PUBLIC_ERROR.moderation, "sensitive_words_detected", "首尾帧模式提示词过长，请精简后重试。"]) expect(triageFailure(error)?.category).toBe("prompt");
        expect(failureAnalysisLabel(triageFailure(PUBLIC_ERROR.moderation)!)).toBe("AI 优化");
    });

    test("服务和参数问题给出现成建议，不归为提示词问题", () => {
        for (const error of [PUBLIC_ERROR.busy, PUBLIC_ERROR.timeout, PUBLIC_ERROR.modelUnavailable, PUBLIC_ERROR.auth, "积分或额度不足，请充值后再试。"]) {
            const triage = triageFailure(error)!;
            expect(triage.category).toBe("service");
            expect(triage.advice.length).toBeGreaterThan(0);
        }
        for (const error of [PUBLIC_ERROR.tooHeavy, PUBLIC_ERROR.aspectRatio, PUBLIC_ERROR.reference, PUBLIC_ERROR.voice, PUBLIC_ERROR.imageTooLarge]) expect(triageFailure(error)?.category).toBe("input");
        expect(triageFailure(PUBLIC_ERROR.generic)?.category).toBe("unknown");
    });

    test("渠道没钱按服务问题处理，不调用模型", () => {
        for (const error of ["模型服务请求失败（HTTP 409）；上游：积分不足，请先兑换积分卡", new Error("模型服务余额不足（HTTP 402），请到渠道供应商充值或更换渠道后重试")]) {
            const triage = triageFailure(error)!;
            expect(triage.category).toBe("service");
            expect(failureAnalysisLabel(triage)).toBe("AI 分析");
        }
    });

    test("提示词引用了不存在的参考图归为提示词问题", () => {
        const triage = triageFailure("提示词引用了 参考图1，但只提供了 0 张参考图，请补齐图片或修改该引用")!;
        expect(triage.category).toBe("prompt");
        expect(failureAnalysisLabel(triage)).toBe("AI 优化");
    });

    test("费用待核对或作品可能已生成时不提供入口", () => {
        for (const error of [PUBLIC_ERROR.costUncertain, PUBLIC_ERROR.resultMissing, PUBLIC_ERROR.resultDownload]) expect(triageFailure(error)).toBeNull();
    });
});

describe("提示词标记", () => {
    const references = [
        { token: "@[asset:a1]", label: "图片1" },
        { token: "@[asset:a10]", label: "图片10" },
    ];

    test("展示名和内部标记可以来回转换", () => {
        const prompt = "@[asset:a10] 看向 @[asset:a1]，<d>[中文]你好</d>";
        const shown = displayFailurePrompt(prompt, references);
        expect(shown).toBe("@图片10 看向 @图片1，<d>[中文]你好</d>");
        expect(restoreFailurePrompt(shown, references)).toBe(prompt);
    });

    test("丢失的引用和台词标记会被列出", () => {
        expect(missingPromptMarks("@图片1 和 @图片10 <d>好</d>", "@图片10 <d>好</d>", references)).toEqual(["@图片1"]);
        expect(missingPromptMarks("@图片1 <d>好</d>", "@图片1 好", references)).toEqual(["</d>", "<d>"]);
    });
});

describe("模型输入与返回", () => {
    test("只发送可公开的失败原因，不带渠道信息", () => {
        const raw = "声明式协议任务失败（任务 abc123）：content_rejected https://up.example.com/v1";
        const content = failureAnalysisMessages({ kind: "video", prompt: "雨夜追逐", error: raw }, triageFailure(raw)!)
            .map((message) => message.content)
            .join("\n");
        expect(content).toContain("雨夜追逐");
        expect(content).toContain(PUBLIC_ERROR.moderation);
        expect(content).not.toMatch(/example\.com|abc123|content_rejected/);
    });

    test("解析返回并去掉没有变化的提示词", () => {
        const payload = { cause: "措辞容易误判", promptRelated: true, suggestions: ["换参考图"], optimizedPrompt: "新提示词", changes: ["改写形容"] };
        expect(parseFailureAnalysis(`说明\n${JSON.stringify(payload)}`, "旧")).toEqual({ ...payload, refused: false, skipped: 0 });
        expect(parseFailureAnalysis(JSON.stringify({ ...payload, optimizedPrompt: "旧" }), "旧")).toMatchObject({ optimizedPrompt: "", changes: [] });
        expect(parseFailureAnalysis("没有 JSON", "旧")).toBeNull();
    });
});

const node = (id: string, type: CanvasNodeType, metadata: CanvasNodeData["metadata"]): CanvasNodeData => ({ id, type, title: id, position: { x: 0, y: 0 }, width: 100, height: 100, metadata });
const link = (fromNodeId: string, toNodeId: string) => ({ id: `${fromNodeId}-${toNodeId}`, fromNodeId, toNodeId });

describe("画布提示词来源", () => {
    test("节点自己的提示词", () => {
        const video = node("v", CanvasNodeType.Video, { prompt: "奔跑", composerContent: "奔跑", status: "error" });
        expect(resolveCanvasPromptTarget(video, [video], [])).toMatchObject({ field: "prompt", prompt: "奔跑", holder: { id: "v" } });
    });

    test("只引用一个文本节点时改文本节点", () => {
        const text = node("t", CanvasNodeType.Text, { content: "她走进雨里" });
        const image = node("i", CanvasNodeType.Image, { prompt: "@文本1", composerContent: "@文本1", status: "error" });
        expect(resolveCanvasPromptTarget(image, [text, image], [link("t", "i")])).toMatchObject({ field: "content", prompt: "她走进雨里", holder: { id: "t" }, source: { id: "i" } });
    });

    test("由生成配置驱动时改配置节点", () => {
        const config = node("c", CanvasNodeType.Config, { composerContent: "城市夜景", generationMode: "image" });
        const image = node("i", CanvasNodeType.Image, { prompt: "城市夜景", status: "error" });
        expect(resolveCanvasPromptTarget(image, [config, image], [link("c", "i")])).toMatchObject({ field: "prompt", holder: { id: "c" } });
    });

    test("重试用新提示词，且不会被当作原样重试拦下", async () => {
        const failed = node("i", CanvasNodeType.Image, { prompt: "旧", composerContent: "旧", generationType: "generation", status: "error", taskId: "task-1", generationErrorCode: "sensitive_words_detected", errorDetails: PUBLIC_ERROR.moderation });
        const latest = node("i", CanvasNodeType.Image, { prompt: "新", composerContent: "新", generationType: "generation", status: "idle" });
        const retried = await retryNode(failed, latest, "i", [latest], []);
        expect(retried.metadata).toMatchObject({ prompt: "新", taskId: "task-1" });
        expect(unchangedModeratedPrompt(retried.metadata, "新")).toBe(false);
    });
});

describe("分析用的文本模型", () => {
    const channel = (models: string[]) => ({ ...defaultConfig.channels[0]!, id: "c", name: "c", scope: "system" as const, baseUrl: "/api/c", apiKey: "system", apiFormat: "openai" as const, models });

    test("默认用指定型号，不跟随用户选的文本模型", () => {
        const config = { ...defaultConfig, channels: [channel(["other", FAILURE_ANALYSIS_TEXT_MODEL])], textModels: ["c::other", `c::${FAILURE_ANALYSIS_TEXT_MODEL}`], textModel: "c::other" };
        expect(failureAnalysisTextModel(config)).toBe(`c::${FAILURE_ANALYSIS_TEXT_MODEL}`);
    });

    test("没有该型号时退回用户的文本模型", () => {
        expect(failureAnalysisTextModel({ ...defaultConfig, channels: [channel(["other"])], textModels: ["c::other"], textModel: "c::other" })).toBe("c::other");
    });
});

describe("各入口", () => {
    const previous = { id: "u", role: "user", mode: "video", content: "@图片1 奔跑", createdAt: "" } as CreationMessage;

    test("创作页：没有提交过的失败不提供直接重新生成", () => {
        const item = { id: "a", role: "assistant", mode: "video", content: "", createdAt: "", status: "error", error: PUBLIC_ERROR.moderation } as CreationMessage;
        expect(creationFailureRequest(item, previous, defaultConfig, undefined).canRegenerate).toBe(false);
        expect(creationFailureRequest({ ...item, taskIds: ["t"] }, previous, defaultConfig, undefined)).toMatchObject({ canRegenerate: true, kind: "video", prompt: "@图片1 奔跑" });
    });

    test("任务：已取消、可重新保存和没有提示词的不提供", () => {
        const task = { id: "t", type: "canvas_video", status: "failed", prompt: "奔跑", error: PUBLIC_ERROR.moderation, attempts: 1, createdAt: "", updatedAt: "" } as GenerationTask;
        expect(taskFailureRequest(task)).toMatchObject({ kind: "video", prompt: "奔跑" });
        for (const patch of [{ status: "cancelled" as const }, { canRecoverMedia: true }, { mediaStage: "upload" as const }, { prompt: " " }]) expect(taskFailureRequest({ ...task, ...patch })).toBeNull();
    });
});

describe("线上暴露的问题", () => {
    test("任务列表的提示词被截短时，用详情里的完整提示词分析", async () => {
        const full = "镜头".repeat(4500);
        const task = { id: "t1", type: "canvas_video", status: "failed", error: PUBLIC_ERROR.moderation, prompt: `${full.slice(0, 500)}...` } as GenerationTask;
        const loaded = await withFullPrompt(task, async (id) => ({ ...task, id, prompt: full }));
        expect(taskFailureRequest(loaded)?.prompt).toBe(full);
        expect(withFullPrompt(task, () => Promise.reject(new Error("断网")))).rejects.toThrow("断网");
    });

    test("建议里有没转义的双引号或换行时仍能读出结果", () => {
        const raw = '{"cause": "描写\\"挽住他手臂\\"偏亲密", "promptRelated": true, "suggestions": ["确认末尾"议论声只在两…"是否完整，补全后再提交。", "先出"沙发边一问一答"一段"], "optimizedPrompt": "第一行\n第二行 <d>你好</d>", "changes": []}';
        expect(() => JSON.parse(raw)).toThrow();
        expect(parseFailureAnalysis(raw, "原文")).toMatchObject({
            cause: '描写"挽住他手臂"偏亲密',
            suggestions: ['确认末尾"议论声只在两…"是否完整，补全后再提交。', '先出"沙发边一问一答"一段'],
            optimizedPrompt: "第一行\n第二行 <d>你好</d>",
        });
        expect(parseFailureAnalysis('{"cause": "没有写完', "原文")).toBeNull();
    });
});

describe("审核失败专项优化", () => {
    const long = `@图片1 走进客厅，挽住他手臂。\n\n镜头2：她挽住他手臂，<d>你来了</d>。${"灯光柔和。".repeat(400)}`;

    test("只有审核失败才带专项规则，长提示词要求返回片段", () => {
        const system = (error: string, prompt: string) => failureAnalysisMessages({ kind: "video", prompt, error }, triageFailure(error)!)[0]!.content;
        expect(system(PUBLIC_ERROR.moderation, "短")).toContain("专项优化");
        expect(system(PUBLIC_ERROR.generic, "短")).not.toContain("专项优化");
        expect(system(PUBLIC_ERROR.moderation, long)).toContain("不要返回全文");
        expect(Object.keys(failureAnalysisTool(long).function.parameters.properties)).toContain("edits");
        expect(Object.keys(failureAnalysisTool("短").function.parameters.properties)).toContain("optimizedPrompt");
    });

    test("片段替换：重复处全部改，其余内容一字不动，对不上的跳过", () => {
        const edits = [
            { find: "挽住他手臂", replace: "走在他身旁", reason: "减少肢体接触" },
            { find: "走进客厅，挽住", replace: "与上一条重叠", reason: "" },
            { find: "原文没有这句", replace: "x", reason: "" },
            { find: "客厅，走在他身旁", replace: "不能改到刚写入的内容", reason: "" },
        ];
        const result = parseFailureAnalysis(JSON.stringify({ cause: "接触描写", promptRelated: true, refused: false, suggestions: [], edits }), long)!;
        expect(result.optimizedPrompt).toBe(long.split("挽住他手臂").join("走在他身旁"));
        expect(result.changes).toEqual(["「挽住他手臂」改为「走在他身旁」：减少肢体接触"]);
        expect(result.skipped).toBe(3);
    });

    test("换行空格写得不同也能对上，特殊符号按原文匹配", () => {
        const raw = { cause: "c", edits: [{ find: "第一行 (a+b)", replace: "$& 新", reason: "" }] };
        expect(parseFailureAnalysis(JSON.stringify(raw), "第一行\n(a+b)。结尾")!.optimizedPrompt).toBe("$& 新。结尾");
    });

    test("不允许生成的内容不给改写", () => {
        const raw = { cause: "需要更换内容", refused: true, optimizedPrompt: "改写", edits: [{ find: "旧", replace: "新", reason: "" }] };
        expect(parseFailureAnalysis(JSON.stringify(raw), "旧内容")).toMatchObject({ refused: true, optimizedPrompt: "", changes: [] });
    });
});

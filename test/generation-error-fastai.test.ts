import { expect, test } from "bun:test";
import { isGenerationCostUncertainError } from "../src/lib/canvas/canvas-generation-batch";
import { isMissingVideoResult } from "../src/lib/creation-message-recovery";
import { generationErrorMessage, isContentModerationError } from "../src/lib/generation-error";
import { PUBLIC_ERROR } from "../src/lib/generation-error-fastai";

// 样例取自线上真实报错；与后端 public_error_fastai_test.go 保持一致。
const CASES: Array<[string, string]> = [
    ["声明式协议任务失败（任务 [任务标识已隐藏]）：内容未通过审核，请调整提示词或参考素材后重新提交。", PUBLIC_ERROR.moderation],
    ["模型服务请求失败（HTTP 451）；上游：prompt or image unsafe", PUBLIC_ERROR.moderation],
    ["声明式协议任务失败（任务 task_IeZE）：首尾帧模式提示词过长，请精简后重试。", "首尾帧模式提示词过长，请精简后重试。"],
    ["声明式协议任务失败（任务 task_x1y2）：Video generation failed", PUBLIC_ERROR.generic],
    ["声明式协议任务失败（任务 chv_gpa_1_2）：GPU 镜像不完整，任务未提交已直接失败：镜像 b1 缺少模型文件 minimax_h3.safetensors。", PUBLIC_ERROR.modelUnavailable],
    ["模型渠道上游余额不足，请联系管理员充值后重试", PUBLIC_ERROR.modelUnavailable],
    ["模型服务余额不足（HTTP 402），请到渠道供应商充值或更换渠道后重试", PUBLIC_ERROR.modelUnavailable],
    ["模型服务鉴权失败，请检查 API Key 和模型权限", PUBLIC_ERROR.auth],
    ["模型服务请求过于频繁或额度不足，请稍后重试；上游：Server at capacity, no free slot.", PUBLIC_ERROR.busy],
    ["模型服务拒绝了请求，请检查模型和参数；上游：happywan 480P 版不支持参考视频", "happywan 480P 版不支持参考视频"],
    ["模型服务拒绝了请求，请检查模型和参数；上游：plugin buming@1.5.0 hook buildSubmitRequest failed", "模型服务拒绝了请求，请检查模型和参数"],
    ["模型服务返回失败，请检查请求内容或渠道配置", PUBLIC_ERROR.generic],
];
const LEAK = /上游|渠道|供应商|API Key|声明式|GPU|镜像|余额|充值|CHANNEL_|task_|chv_|buming|任务标识|\.(?:com|lat|safetensors)/i;

test("真实报错转成可操作的原因且不透露渠道信息", () => {
    for (const [raw, want] of CASES) {
        const got = generationErrorMessage(raw);
        expect(got).toBe(want);
        expect(got).not.toMatch(LEAK);
    }
});

test("归类后的文案再次处理保持不变", () => {
    for (const message of Object.values(PUBLIC_ERROR)) expect(generationErrorMessage(message)).toBe(message);
});

test("费用待核对、结果找回和原样重试的判断不受新文案影响", () => {
    expect(isGenerationCostUncertainError(PUBLIC_ERROR.costUncertain)).toBe(true);
    expect(isMissingVideoResult(PUBLIC_ERROR.resultMissing)).toBe(true);
    // 审核偶有误判，允许用户原样重试一次。
    expect(isContentModerationError(PUBLIC_ERROR.moderation)).toBe(false);
});

test("平台自己的积分提示保持原样", () => {
    expect(generationErrorMessage("积分不足，请先充值")).toBe("积分不足，请先充值");
});

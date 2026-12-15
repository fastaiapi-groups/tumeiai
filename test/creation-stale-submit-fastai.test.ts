import { expect, test } from "bun:test";

import { CREATION_SUBMIT_STALE_ERROR_FASTAI, CREATION_SUBMIT_STALE_MS_FASTAI, settleStaleCreationSubmitsFastai } from "../src/pages/create/creation-stale-submit-fastai";
import type { CreationConversation, CreationMessage } from "../src/pages/create/creation-types";

const now = Date.parse("2026-12-15T10:00:00Z");
const at = (ms: number) => new Date(now - ms).toISOString();
const message = (patch: Partial<CreationMessage>): CreationMessage => ({ id: "m", role: "assistant", content: "", mode: "image", createdAt: at(0), status: "pending", ...patch });
const conversation = (messages: CreationMessage[]): CreationConversation => ({ id: "c", title: "", updatedAt: at(0), messages });

test("提交超时且没有任务的消息收尾为未能开始生成", () => {
    const stale = message({ id: "stale", createdAt: at(116 * 60 * 60 * 1000), generationStatus: "running" });
    const [settled] = settleStaleCreationSubmitsFastai([conversation([stale])], now);
    const result = settled.messages[0];
    expect(result.status).toBe("error");
    expect(result.error).toBe(CREATION_SUBMIT_STALE_ERROR_FASTAI);
    expect(result.taskIds).toBeUndefined();
    expect(result.generationStatus).toBeUndefined();
});

test("仍在提交窗口内、已有任务或已结束的消息保持原样", () => {
    const conversations = [
        conversation([
            message({ id: "fresh", createdAt: at(CREATION_SUBMIT_STALE_MS_FASTAI - 1000) }),
            message({ id: "running", createdAt: at(CREATION_SUBMIT_STALE_MS_FASTAI * 10), taskIds: ["t1"] }),
            message({ id: "done", createdAt: at(CREATION_SUBMIT_STALE_MS_FASTAI * 10), status: "done" }),
            message({ id: "user", role: "user", createdAt: at(CREATION_SUBMIT_STALE_MS_FASTAI * 10) }),
        ]),
    ];
    expect(settleStaleCreationSubmitsFastai(conversations, now)).toBe(conversations);
});

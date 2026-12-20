import assert from "node:assert/strict";
import test from "node:test";

// @ts-expect-error -- Node 原生 TypeScript 测试运行器需要保留扩展名。
import { creationRoundFastai } from "./creation-delete-round-fastai.tsx";

const at = "2026-12-20T00:00:00.000Z";
const messages = [
    { id: "u1", role: "user" as const, content: "第一轮", createdAt: at },
    { id: "a1", role: "assistant" as const, content: "回复一", createdAt: at, status: "done" as const },
    { id: "u2", role: "user" as const, content: "第二轮", createdAt: at },
    { id: "a2", role: "assistant" as const, content: "回复二", createdAt: at, status: "error" as const },
    { id: "a2b", role: "assistant" as const, content: "补充", createdAt: at, status: "done" as const },
    { id: "u3", role: "user" as const, content: "第三轮", createdAt: at },
    { id: "a3", role: "assistant" as const, content: "", createdAt: at, status: "streaming" as const },
];

test("一轮包含提问及到下一条提问之前的全部回复", () => {
    assert.deepEqual(creationRoundFastai(messages, "u2"), { messageIds: ["u2", "a2", "a2b"], busy: false });
});

test("还在生成的一轮标记为忙碌", () => {
    assert.deepEqual(creationRoundFastai(messages, "u3"), { messageIds: ["u3", "a3"], busy: true });
});

test("不是用户消息或不存在时不删除", () => {
    assert.equal(creationRoundFastai(messages, "a1"), null);
    assert.equal(creationRoundFastai(messages, "missing"), null);
});

import assert from "node:assert/strict";
import test from "node:test";

// @ts-expect-error -- Node 原生 TypeScript 测试运行器需要保留扩展名。
import { budgetCreationTextHistoryFastai, creationTextInputBudgetFastai } from "./creation-text-history-fastai.ts";

type Message = { role: "user" | "assistant"; content: string };

function rounds(count: number, replyChars: number): Message[] {
    return Array.from({ length: count }, (_, index) => [
        { role: "user" as const, content: `第${index + 1}轮指令` },
        { role: "assistant" as const, content: "剧".repeat(replyChars) },
    ]).flat();
}

test("短对话原样发送", () => {
    const history = rounds(3, 100);
    const result = budgetCreationTextHistoryFastai(history, "继续写", { contextWindowTokens: 128_000, maxOutputTokens: 16_384 });

    assert.deepEqual(result.history, history);
    assert.equal(result.omittedRounds, 0);
    assert.equal(result.keptRounds, 3);
});

test("超出模型窗口时从最早的整轮开始丢弃，保留最近的对话", () => {
    // 50 轮 × 5000 字，远超 128K 窗口，对应生产上 28 万字的长对话。
    const history = rounds(50, 5_000);
    const capability = { contextWindowTokens: 128_000, maxOutputTokens: 16_384 };
    const result = budgetCreationTextHistoryFastai(history, "输出第 21–30 集剧本", capability);

    assert.ok(result.omittedRounds > 0);
    assert.equal(result.omittedRounds + result.keptRounds, 50);
    assert.equal(result.history[0]!.role, "user");
    assert.equal(result.history.at(-2)!.content, "第50轮指令");
    const tokens = result.history.reduce((sum, message) => sum + message.content.length * 1.5 + 16, 0);
    assert.ok(tokens <= creationTextInputBudgetFastai(capability));
});

test("本轮提示词本身已占满预算时不带历史，但仍然发送", () => {
    const history = rounds(2, 100);
    const result = budgetCreationTextHistoryFastai(history, "长".repeat(10_000), { contextWindowTokens: 8_192, maxOutputTokens: 1_024 });

    assert.deepEqual(result.history, []);
    assert.equal(result.omittedRounds, 2);
});

test("历史以助手回复开头时丢掉孤立回复，不计入省略轮数", () => {
    const history: Message[] = [{ role: "assistant", content: "孤立回复" }, ...rounds(2, 10)];
    const result = budgetCreationTextHistoryFastai(history, "继续");

    assert.equal(result.history[0]!.role, "user");
    assert.equal(result.history.length, 4);
    assert.equal(result.omittedRounds, 0);
});

test("未配置能力时按 128K 默认窗口计算", () => {
    assert.equal(creationTextInputBudgetFastai(), creationTextInputBudgetFastai({ contextWindowTokens: 128_000, maxOutputTokens: 16_384 }));
});

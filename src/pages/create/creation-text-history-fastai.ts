// fastai: 创作页文本对话的上下文预算。
// 创作页原本把整段历史原样发给模型；对话超过模型窗口后，上游会静默截掉请求末尾，
// 连同本轮指令一起丢失，模型只会接着历史里最后一段内容往下写。
// 这里在发出前按模型能力配置的窗口，从最早的整轮对话开始丢弃，保证本轮指令一定发出。
// 预算公式和 Token 估算与 lib/canvas/agent-context-budget.ts 保持一致（中文按偏保守估算）。

export type CreationTextHistoryMessageFastai = { role: "user" | "assistant"; content: string };

export type CreationTextHistoryCapabilityFastai = {
    contextWindowTokens?: number;
    maxOutputTokens?: number;
};

export type CreationTextHistoryBudgetFastai = {
    history: CreationTextHistoryMessageFastai[];
    /** 未发送的较早轮次数（一轮 = 一条用户消息及其后的回复）。 */
    omittedRounds: number;
    keptRounds: number;
};

const DEFAULT_CONTEXT_WINDOW_TOKENS = 128_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 16_384;
const MESSAGE_OVERHEAD_TOKENS = 16;

export function creationTextInputBudgetFastai(capability?: CreationTextHistoryCapabilityFastai) {
    const contextWindow = Math.max(4_096, capability?.contextWindowTokens || DEFAULT_CONTEXT_WINDOW_TOKENS);
    const maxOutput = Math.max(256, Math.min(capability?.maxOutputTokens || DEFAULT_MAX_OUTPUT_TOKENS, contextWindow - 1));
    const overhead = Math.max(4_096, Math.min(32_768, Math.floor(contextWindow / 25)));
    return Math.max(1_024, contextWindow - maxOutput - overhead);
}

export function estimateCreationTextTokensFastai(text: string) {
    const ascii = text.match(/[\x00-\x7f]/g)?.length || 0;
    return Math.max(1, Math.ceil(ascii / 4 + (text.length - ascii) * 1.5));
}

function messageTokens(message: CreationTextHistoryMessageFastai) {
    return estimateCreationTextTokensFastai(message.content) + MESSAGE_OVERHEAD_TOKENS;
}

/**
 * 按整轮裁掉最早的历史，使「历史 + 本轮提示词 + 系统提示词」不超过模型输入预算。
 * 本轮提示词永远保留；裁剪后的历史总以用户消息开头，不会留下没有提问的孤立回复。
 */
export function budgetCreationTextHistoryFastai(history: CreationTextHistoryMessageFastai[], prompt: string, capability?: CreationTextHistoryCapabilityFastai, systemPrompt = ""): CreationTextHistoryBudgetFastai {
    const rounds: CreationTextHistoryMessageFastai[][] = [];
    for (const message of history) {
        if (message.role === "user" || rounds.length === 0) rounds.push([]);
        rounds[rounds.length - 1]!.push(message);
    }
    const budget = creationTextInputBudgetFastai(capability);
    let remaining = estimateCreationTextTokensFastai(prompt) + MESSAGE_OVERHEAD_TOKENS + (systemPrompt.trim() ? estimateCreationTextTokensFastai(systemPrompt) : 0);
    for (const round of rounds) for (const message of round) remaining += messageTokens(message);
    let omitted = 0;
    // 第一组若以助手消息开头（历史残缺），先丢掉它，避免历史以回复开头。
    if (rounds.length && rounds[0]![0]?.role !== "user") {
        for (const message of rounds[0]!) remaining -= messageTokens(message);
        omitted = 1;
    }
    while (remaining > budget && omitted < rounds.length) {
        for (const message of rounds[omitted]!) remaining -= messageTokens(message);
        omitted++;
    }
    const kept = rounds.slice(omitted);
    const leadingOrphan = rounds.length > 0 && rounds[0]![0]?.role !== "user" ? 1 : 0;
    return {
        history: kept.flat(),
        omittedRounds: omitted - (omitted > 0 ? leadingOrphan : 0),
        keptRounds: kept.length,
    };
}

const warnedConversationsFastai = new Set<string>();

/** 每个对话在本次页面会话里只提示一次，避免长对话每次发送都弹提示。 */
export function warnCreationTextHistoryTrimmedFastai(toast: { warning: (content: string, duration?: number) => unknown }, conversationId: string, result: CreationTextHistoryBudgetFastai) {
    if (!result.omittedRounds || warnedConversationsFastai.has(conversationId)) return;
    warnedConversationsFastai.add(conversationId);
    toast.warning(`对话较长，本次只把最近 ${result.keptRounds} 轮发给模型，更早的 ${result.omittedRounds} 轮未发送（记录仍保留）。需要完整上下文时，建议删除不需要的轮次，或新建创作并粘贴定稿内容。`, 8);
}

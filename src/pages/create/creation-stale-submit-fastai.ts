import type { CreationConversation, CreationMessage } from "./creation-types";

/**
 * 生成消息先落进对话，再去后端建任务；建好后才写入 taskIds。提交途中刷新、关页或断网时，
 * 消息会停在“生成中”且没有任务可跟进，恢复监听和对账都接不上，卡片会一直显示“正在提交”。
 * 超过这个时长仍没有任务的消息按“未能开始生成”收尾。阈值留足上传参考素材的时间，
 * 也避开另一个标签页里仍在提交的消息。
 */
export const CREATION_SUBMIT_STALE_MS_FASTAI = 30 * 60 * 1000;

export const CREATION_SUBMIT_STALE_ERROR_FASTAI = "这次提交在建立生成任务前中断（例如页面刷新或网络断开），任务没有发出。可以重新编辑后再次生成。";

function staleSubmitFastai(message: CreationMessage, now: number) {
    if (message.role !== "assistant" || message.status !== "pending" || message.taskIds?.length) return false;
    const createdAt = Date.parse(message.createdAt);
    return Number.isFinite(createdAt) && now - createdAt > CREATION_SUBMIT_STALE_MS_FASTAI;
}

/** 收尾残留的提交中消息；没有变化时返回原数组，便于调用方跳过重渲染。 */
export function settleStaleCreationSubmitsFastai(conversations: CreationConversation[], now = Date.now()): CreationConversation[] {
    let changed = false;
    const next = conversations.map((conversation) => {
        if (!conversation.messages.some((message) => staleSubmitFastai(message, now))) return conversation;
        changed = true;
        return {
            ...conversation,
            messages: conversation.messages.map((message) =>
                staleSubmitFastai(message, now)
                    ? { ...message, status: "error" as const, error: CREATION_SUBMIT_STALE_ERROR_FASTAI, errorKind: undefined, syncInterrupted: undefined, generationStatus: undefined, generationStage: undefined, generationProgress: undefined }
                    : message,
            ),
        };
    });
    return changed ? next : conversations;
}

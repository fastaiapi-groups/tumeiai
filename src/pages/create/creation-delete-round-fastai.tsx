// fastai: 创作对话「删除这一轮」。
// 一轮 = 一条用户消息及其后、下一条用户消息之前的全部回复。删除走与「重新生成」相同的
// CreationHistorySync.removeMessages，服务端记录墓碑，删掉的内容不再进入后续模型上下文。
// 生成出的图片、视频仍保留在素材与任务记录里，这里只删对话记录。
import { Trash2 } from "lucide-react";
import { Tooltip } from "@/components/ui/base/tooltip";
import type { CreationMessage } from "./creation-types";

export type CreationRoundFastai = { messageIds: string[]; busy: boolean };

/** 找出以 userMessageId 开头的整轮；不是用户消息时返回 null。 */
export function creationRoundFastai(messages: CreationMessage[], userMessageId: string): CreationRoundFastai | null {
    const start = messages.findIndex((message) => message.id === userMessageId);
    if (start < 0 || messages[start]!.role !== "user") return null;
    const round = [messages[start]!];
    for (let index = start + 1; index < messages.length && messages[index]!.role !== "user"; index++) round.push(messages[index]!);
    return {
        messageIds: round.map((message) => message.id),
        busy: round.some((message) => message.status === "pending" || message.status === "streaming"),
    };
}

export function CreationDeleteRoundButtonFastai({ onDelete }: { onDelete: () => void }) {
    return (
        <Tooltip title="删除这一轮">
            <button type="button" className="creation-user-message-delete" aria-label="删除这一轮对话" onClick={onDelete}>
                <Trash2 />
            </button>
        </Tooltip>
    );
}

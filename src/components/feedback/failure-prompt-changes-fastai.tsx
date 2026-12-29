// fastai: 明显标出 AI 改了哪里：先给总数提醒，再逐条列原文和新文，全文里同样高亮。
import { useState } from "react";
import { App, Button } from "antd";
import { ClipboardList, TriangleAlert } from "lucide-react";

import { promptChangeListText, type PromptChange, type PromptDiffPart } from "@/lib/failure-prompt-diff-fastai";

const VISIBLE_CHANGES = 20;

function Parts({ parts, side }: { parts: PromptDiffPart[]; side?: "before" | "after" }) {
    const hidden = side === "before" ? "add" : side === "after" ? "del" : "";
    return parts
        .filter((part) => part.type !== hidden)
        .map((part, index) => {
            if (part.type === "same") return <span key={index}>{part.text}</span>;
            return part.type === "del" ? <del key={index}>{part.text}</del> : <ins key={index}>{part.text}</ins>;
        });
}

/** 全文视图：删除的内容划掉，新增的内容高亮。 */
export function PromptDiffText({ parts, labelledBy }: { parts: PromptDiffPart[]; labelledBy?: string }) {
    return (
        <pre className="failure-analysis-original failure-analysis-diff" aria-labelledby={labelledBy} tabIndex={0}>
            <Parts parts={parts} />
        </pre>
    );
}

type Props = {
    changes: PromptChange[];
    /** 整体精简会改动大部分描述，只逐条列台词，其余看全文高亮。 */
    condensed: boolean;
    /** 精简前后的字数。 */
    lengths: [before: number, after: number];
    reasons?: Array<{ find: string; reason: string }>;
};

export function PromptChangeList({ changes, condensed, lengths, reasons = [] }: Props) {
    const { message } = App.useApp();
    const [expanded, setExpanded] = useState(false);
    if (!changes.length) return null;
    const dialogues = changes.filter((change) => change.dialogue);
    const listed = condensed ? dialogues : [...dialogues, ...changes.filter((change) => !change.dialogue)];
    const visible = expanded ? listed : listed.slice(0, VISIBLE_CHANGES);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(promptChangeListText(listed));
            message.success("改动清单已复制");
        } catch {
            message.error("复制失败，请手动选择文字复制");
        }
    };
    return (
        <section className="failure-analysis-changes">
            <div className="failure-analysis-changes-summary" role="status">
                <TriangleAlert aria-hidden="true" />
                <p>
                    <strong>{condensed ? `AI 已把提示词精简重写：${lengths[0].toLocaleString("zh-CN")} 字改为 ${lengths[1].toLocaleString("zh-CN")} 字` : `提示词改了 ${changes.length} 处`}</strong>
                    {dialogues.length ? `，其中台词 ${dialogues.length} 句` : "，台词没有改动"}。请核对后再应用。
                </p>
                {listed.length ? (
                    <Button size="small" icon={<ClipboardList className="size-4" />} onClick={() => void copy()}>
                        复制改动清单
                    </Button>
                ) : null}
            </div>
            {visible.length ? (
                <ol aria-label="改动对照">
                    {visible.map((change, index) => {
                        const reason = reasons.find((item) => change.before.includes(item.find) || item.find.includes(change.before || "\u0000"))?.reason;
                        return (
                            <li key={`${index}-${change.before}`}>
                                <p className="failure-analysis-change-label">
                                    <b className={change.dialogue ? "is-dialogue" : undefined}>{change.dialogue ? "台词" : "描述"}</b>
                                    {change.label ? <span>{change.label}</span> : null}
                                </p>
                                <p>
                                    <span className="failure-analysis-change-side">原</span>
                                    {change.before ? <Parts parts={change.parts} side="before" /> : "（无）"}
                                </p>
                                <p>
                                    <span className="failure-analysis-change-side">改</span>
                                    {change.after ? <Parts parts={change.parts} side="after" /> : "（删除）"}
                                </p>
                                {reason ? <p className="failure-analysis-note">理由：{reason}</p> : null}
                            </li>
                        );
                    })}
                </ol>
            ) : null}
            {listed.length > VISIBLE_CHANGES ? (
                <Button size="small" type="text" onClick={() => setExpanded((value) => !value)}>
                    {expanded ? "收起" : `展开其余 ${listed.length - VISIBLE_CHANGES} 处`}
                </Button>
            ) : null}
        </section>
    );
}

import { Button } from "antd";
import { Maximize2, Music2, Video } from "lucide-react";
import { useRef, useState } from "react";

import { CanvasResourceMentionTextarea, type CanvasResourceMentionTextareaActions } from "@/components/canvas/canvas-resource-mention-textarea";
import { AppModal } from "@/components/ui/product/app-modal/app-modal";
import { canvasResourceMentionToken, type CanvasResourceReference } from "@/lib/canvas/canvas-resource-references";
import { cn } from "@/lib/utils";

import "./fastai-prompt-expand.css";

type Props = {
    value: string;
    references: CanvasResourceReference[];
    maxChars: number;
    placeholder: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
};

/** 画面描述的放大编辑：与面板内输入框共用同一份文本，关闭即保留，不需要另外保存。 */
export function FastaiPromptExpand({ value, references, maxChars, placeholder, onChange, onSubmit }: Props) {
    const [open, setOpen] = useState(false);
    const bodyRef = useRef<HTMLDivElement | null>(null);
    const actionsRef = useRef<CanvasResourceMentionTextareaActions | null>(null);
    const close = () => setOpen(false);

    return (
        <>
            <button type="button" className="fastai-prompt-expand-trigger" aria-haspopup="dialog" title="放大编辑画面描述" onClick={() => setOpen(true)}>
                <Maximize2 aria-hidden="true" />
                放大
            </button>
            <AppModal
                open={open}
                title="画面描述"
                centered
                width="min(960px, calc(100vw - 32px))"
                className="fastai-prompt-expand-modal"
                onCancel={close}
                afterOpenChange={(visible) => {
                    const editor = visible ? bodyRef.current?.querySelector<HTMLElement>("textarea, [contenteditable='true']") : null;
                    if (!editor) return;
                    // 光标落在文末，打开就能接着写；视图仍从开头显示，方便通读。
                    editor.focus({ preventScroll: true });
                    if (editor instanceof HTMLTextAreaElement) editor.setSelectionRange(editor.value.length, editor.value.length);
                    else {
                        window.getSelection()?.selectAllChildren(editor);
                        window.getSelection()?.collapseToEnd();
                    }
                    editor.scrollTop = 0;
                }}
                footer={
                    <div className="fastai-prompt-expand-footer">
                        <span className={cn(value.length > maxChars * 0.9 && "is-warning")}>
                            {value.length.toLocaleString("zh-CN")} / {maxChars.toLocaleString("zh-CN")}
                        </span>
                        <span className="fastai-prompt-expand-hint">输入 @ 引用素材 · ⌘ / Ctrl + Enter 生成</span>
                        <Button type="primary" onClick={close}>
                            完成
                        </Button>
                    </div>
                }
            >
                <div ref={bodyRef} className="fastai-prompt-expand-body">
                    {references.length ? (
                        <div className="fastai-prompt-expand-references" role="group" aria-label="参考素材，点击插入到光标处">
                            {references.map((reference) => (
                                <button
                                    key={reference.id}
                                    type="button"
                                    title={`插入 @${reference.label}`}
                                    // 保住编辑器的光标位置，素材才能插到正在写的地方。
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => actionsRef.current?.insertTextAtSelection(canvasResourceMentionToken(reference))}
                                >
                                    {reference.kind === "image" && reference.previewUrl ? <img src={reference.previewUrl} alt="" /> : reference.kind === "audio" ? <Music2 aria-hidden="true" /> : <Video aria-hidden="true" />}
                                    <span>{reference.label}</span>
                                </button>
                            ))}
                        </div>
                    ) : null}
                    <CanvasResourceMentionTextarea
                        aria-label="放大编辑画面描述，可输入 @ 引用素材"
                        className="fastai-prompt-expand-input"
                        containerClassName="fastai-prompt-expand-editor"
                        value={value}
                        references={references}
                        actionsRef={actionsRef}
                        mentionMenuWidth={640}
                        mentionMenuLabels={{ connected: "参考素材", search: "搜索参考素材" }}
                        onChange={onChange}
                        onSubmit={() => {
                            close();
                            onSubmit();
                        }}
                        sendOnEnter={false}
                        style={{ color: "var(--user-ink)" }}
                        placeholder={placeholder}
                        maxLength={maxChars}
                    />
                </div>
            </AppModal>
        </>
    );
}

// fastai: 转绘工作台 AI 助手（§18.9）。助手只读项目回答问题，界面动作在这里执行并回执给后端。
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Input } from "antd";
import { useEffect, useRef, useState } from "react";

import { AppDrawer } from "@/components/ui/product/app-drawer";
import { askRedrawAssistant, clearRedrawAssistant, listRedrawAssistant, receiptRedrawAssistant, type RedrawAssistantAction, type RedrawAssistantMessage, type RedrawAssistantReceipt } from "@/services/api/redraw-fastai";

const TAB_LABEL: Record<string, string> = {
    lines: "台词",
    assets: "资产",
    shots: "镜头",
    cast: "人物表",
    videos: "镜头视频",
    final: "成片",
    book: "剧本书",
    log: "日志",
    calls: "调用记录",
};

const EXAMPLES = ["现在到哪一步了？", "哪些镜头有问题？", "钱花在哪里了？", "镜头 3 为什么失败？"];

export function actionLabel(action: RedrawAssistantAction) {
    switch (action.type) {
        case "goto_tab":
            return `打开「${TAB_LABEL[action.tab] ?? action.tab}」`;
        case "highlight_shot":
            return `定位镜头 ${action.shot}`;
        case "select_shots":
            return `标出镜头 ${action.shots.join("、")}`;
        case "open_asset":
            return `查看「${action.name}」`;
    }
}

/** 高亮页面里的元素并滚到第一个；返回找到的个数。 */
function flash(selector: string) {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
    nodes.forEach((node) => {
        node.classList.remove("fastai-redraw-flash");
        void node.offsetWidth;
        node.classList.add("fastai-redraw-flash");
        window.setTimeout(() => node.classList.remove("fastai-redraw-flash"), 2400);
    });
    nodes[0]?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    return nodes.length;
}

/** 等页签切换渲染完再找元素。 */
const nextFrame = () => new Promise<void>((resolve) => window.setTimeout(resolve, 120));

type Props = {
    open: boolean;
    onClose: () => void;
    projectId: string;
    tabs: string[];
    setTab: (tab: string) => void;
    /** 镜头所在页签：画风转绘在「镜头视频」，精准转绘在「镜头」。 */
    shotTab: string;
};

export function RedrawAssistantDrawer({ open, onClose, projectId, tabs, setTab, shotTab }: Props) {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const queryKey = ["redraw-fastai", "assistant", projectId];
    const [question, setQuestion] = useState("");
    const listRef = useRef<HTMLDivElement>(null);
    const messages = useQuery({
        queryKey,
        queryFn: ({ signal }) => listRedrawAssistant(projectId, signal),
        enabled: open,
        refetchInterval: (query) => (query.state.data?.some((item) => item.state === "running") ? 2000 : false),
    });
    const ask = useMutation({
        mutationFn: (text: string) => askRedrawAssistant(projectId, text),
        onSuccess: (data) => {
            queryClient.setQueryData(queryKey, data);
            setQuestion("");
        },
        onError: (error) => message.error(error instanceof Error ? error.message : "提问失败"),
    });
    const clear = useMutation({
        mutationFn: () => clearRedrawAssistant(projectId),
        onSuccess: () => queryClient.setQueryData(queryKey, []),
    });

    useEffect(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
    }, [messages.data?.length, messages.data?.at(-1)?.state]);

    const run = async (item: RedrawAssistantMessage, index: number): Promise<RedrawAssistantReceipt> => {
        const action = item.actions[index];
        switch (action.type) {
            case "goto_tab":
                if (!tabs.includes(action.tab)) return { index, ok: false, note: "这个项目没有这个页签" };
                setTab(action.tab);
                return { index, ok: true };
            case "highlight_shot":
            case "select_shots": {
                setTab(shotTab);
                await nextFrame();
                const shots = action.type === "highlight_shot" ? [action.shot] : action.shots;
                const found = flash(shots.map((n) => `[data-redraw-shot="${n}"]`).join(","));
                return found ? { index, ok: true } : { index, ok: false, note: "页面上没有这个镜头" };
            }
            case "open_asset": {
                setTab("assets");
                await nextFrame();
                const found = flash(`[data-redraw-asset="${CSS.escape(action.name)}"]`);
                return found ? { index, ok: true } : { index, ok: false, note: "没有这个资产" };
            }
        }
    };

    const runAll = async (item: RedrawAssistantMessage, only?: number) => {
        const results: RedrawAssistantReceipt[] = [];
        for (let i = 0; i < item.actions.length; i++) {
            if (only === undefined || only === i) results.push(await run(item, i));
        }
        try {
            const updated = await receiptRedrawAssistant(projectId, item.id, results);
            queryClient.setQueryData<RedrawAssistantMessage[]>(queryKey, (old) => old?.map((m) => (m.id === updated.id ? updated : m)));
        } catch {
            // 回执只是记录，失败不影响界面动作。
        }
        const failed = results.filter((r) => !r.ok);
        if (failed.length) message.warning(failed.map((r) => r.note).join("；"));
    };

    // 新回答到达时自动执行它的界面动作（只执行一次：有回执就不再执行）。
    const last = messages.data?.at(-1);
    const autoRan = useRef<string>("");
    useEffect(() => {
        if (!open || !last || last.role !== "assistant" || last.state !== "done" || !last.actions.length || last.receipt?.length || autoRan.current === last.id) return;
        autoRan.current = last.id;
        void runAll(last);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, last?.id, last?.state]);

    const send = (text: string) => {
        const value = text.trim();
        if (!value || ask.isPending) return;
        ask.mutate(value);
    };
    const waiting = ask.isPending || messages.data?.some((item) => item.state === "running");

    return (
        <AppDrawer
            title="AI 助手"
            open={open}
            onClose={onClose}
            width={440}
            mask={false}
            extra={
                <Button size="small" disabled={!messages.data?.length || clear.isPending} onClick={() => clear.mutate()}>
                    清空
                </Button>
            }
        >
            <div className="fastai-redraw-assistant">
                <div className="fastai-redraw-assistant-list" ref={listRef} aria-live="polite">
                    {!messages.data?.length ? (
                        <div className="fastai-redraw-muted">
                            <p>问我这个项目的进度、问题和花费，我会告诉你去哪里处理，并带你过去。我不会替你改数据或花钱。</p>
                            <div className="fastai-redraw-assistant-examples">
                                {EXAMPLES.map((text) => (
                                    <Button key={text} size="small" onClick={() => send(text)} disabled={waiting}>
                                        {text}
                                    </Button>
                                ))}
                            </div>
                        </div>
                    ) : (
                        messages.data.map((item) => (
                            <div key={item.id} className="fastai-redraw-assistant-msg" data-role={item.role} data-state={item.state}>
                                <p>{item.state === "running" ? "思考中…" : item.content}</p>
                                {item.actions.length ? (
                                    <div className="fastai-redraw-assistant-actions">
                                        {item.actions.map((action, index) => {
                                            const receipt = item.receipt?.find((r) => r.index === index);
                                            return (
                                                <Button key={index} size="small" onClick={() => void runAll(item, index)} title={receipt && !receipt.ok ? receipt.note : undefined}>
                                                    {actionLabel(action)}
                                                    {receipt ? (receipt.ok ? " ✓" : " ✕") : ""}
                                                </Button>
                                            );
                                        })}
                                    </div>
                                ) : null}
                            </div>
                        ))
                    )}
                </div>
                <div className="fastai-redraw-assistant-input">
                    <Input.TextArea
                        value={question}
                        onChange={(event) => setQuestion(event.target.value)}
                        placeholder="问点什么，回车发送，Shift+回车换行"
                        autoSize={{ minRows: 2, maxRows: 6 }}
                        maxLength={1000}
                        onPressEnter={(event) => {
                            if (event.shiftKey || event.nativeEvent.isComposing) return;
                            event.preventDefault();
                            send(question);
                        }}
                    />
                    <Button type="primary" loading={waiting} disabled={!question.trim()} onClick={() => send(question)}>
                        发送
                    </Button>
                </div>
            </div>
        </AppDrawer>
    );
}

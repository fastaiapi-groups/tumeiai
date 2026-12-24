// fastai: 画布 - 打开节点的生成面板时，如果面板底部（生成按钮）落在窗口外，把画布上移到刚好看得见。
// 只在面板打开后调整一次，之后用户拖动或缩放画布不再干预。
import { useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";

import { promptPanelShift } from "@/lib/canvas/reveal-prompt-panel-fastai";
import type { ViewportTransform } from "@/types/canvas";

// 等面板量完内容高度；用户还按着鼠标（在拖节点）时不动画布。
const SETTLE_MS = 260;

export function useRevealPromptPanelFastai(nodeId: string | null, containerRef: RefObject<HTMLDivElement | null>, viewportRef: RefObject<ViewportTransform>, setViewport: Dispatch<SetStateAction<ViewportTransform>>) {
    useEffect(() => {
        if (!nodeId) return;
        let pressed = false;
        const down = () => (pressed = true);
        const up = () => (pressed = false);
        window.addEventListener("pointerdown", down, true);
        window.addEventListener("pointerup", up, true);
        const timer = window.setTimeout(() => {
            const container = containerRef.current;
            // 面板浮在画布外层，不在画布容器里面。
            const panel = document.querySelector<HTMLElement>("[data-canvas-node-panel]");
            if (pressed || !container || !panel) return;
            const shift = promptPanelShift(panel.getBoundingClientRect(), container.getBoundingClientRect());
            if (!shift) return;
            const next = { ...viewportRef.current, y: viewportRef.current.y - shift };
            viewportRef.current = next;
            setViewport(next);
        }, SETTLE_MS);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener("pointerdown", down, true);
            window.removeEventListener("pointerup", up, true);
        };
    }, [nodeId, containerRef, viewportRef, setViewport]);
}

// fastai: 页面右侧有固定操作栏（如新建短剧的预计积分与开工按钮）时，让悬浮助手停在这一栏左边。
// 栏内放一个 <AgentLauncherClearance />，它上报这一栏的实际位置；栏不在了就恢复。
import { useEffect, useRef } from "react";
import { create } from "zustand";

const GAP = 24;

const useClearanceStore = create<{ right: number }>(() => ({ right: 0 }));

/** 右侧栏占用的宽度换成助手离右边缘的最小距离；单栏布局里栏占满整行，让不开也不用让。 */
export function launcherClearance(rect: { left: number; width: number }, viewportWidth: number) {
    return rect.width <= 0 || rect.width > viewportWidth / 2 ? 0 : Math.max(0, Math.round(viewportWidth - rect.left + GAP));
}

/** 助手离右边缘的最小距离；没有页面要求时为 0。 */
export function useAgentLauncherClearance() {
    return useClearanceStore((state) => state.right);
}

export function AgentLauncherClearance() {
    const ref = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        const bar = ref.current?.parentElement;
        if (!bar) return;
        const measure = () => useClearanceStore.setState({ right: launcherClearance(bar.getBoundingClientRect(), window.innerWidth) });
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(bar);
        window.addEventListener("resize", measure);
        return () => {
            observer.disconnect();
            window.removeEventListener("resize", measure);
            useClearanceStore.setState({ right: 0 });
        };
    }, []);
    return <span ref={ref} hidden />;
}

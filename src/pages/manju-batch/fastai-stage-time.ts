// fastai: 批量转绘的步骤耗时——显示格式、开关记忆和进行中的走秒。
import { useEffect, useState } from "react";

const SHOW_KEY = "fastai:manju-batch:show-stage-time";

/** 45秒、3分12秒、1小时05分。 */
export function formatElapsed(ms: number) {
    const seconds = Math.floor(ms / 1000);
    if (seconds < 1) return "不到1秒";
    if (seconds < 60) return `${seconds}秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}分${String(seconds % 60).padStart(2, "0")}秒`;
    return `${Math.floor(minutes / 60)}小时${String(minutes % 60).padStart(2, "0")}分`;
}

/** 「显示步骤耗时」开关，记在本机，默认关。 */
export function useShowStageTime() {
    const [show, setShow] = useState(() => {
        try {
            return localStorage.getItem(SHOW_KEY) === "1";
        } catch {
            return false;
        }
    });
    const update = (next: boolean) => {
        setShow(next);
        try {
            localStorage.setItem(SHOW_KEY, next ? "1" : "0");
        } catch (error) {
            console.warn("步骤耗时开关无法保存", error);
        }
    };
    return [show, update] as const;
}

/** 距上次刷新过去的毫秒数，每秒更新；两次刷新之间进行中的步骤靠它走秒，不依赖本机时钟和服务器一致。 */
export function useSinceUpdate(updatedAt: number, active: boolean) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!active) return;
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [active]);
    return active && updatedAt ? Math.max(0, now - updatedAt) : 0;
}

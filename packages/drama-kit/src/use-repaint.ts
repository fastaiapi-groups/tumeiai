/**
 * 重绘作品的状态与任务进度：定时拉取，有在跑的任务时每 POLL_ACTIVE_MS 刷新，否则 POLL_IDLE_MS。不依赖 React Query，
 * 两个宿主（tumeiai 网页、manju-studio）都能用。宿主只提供怎么取数据（load），例如 manju-studio 经主进程网关转发。
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { isActiveJob, type DramaJob, type RepaintView } from "./types";

export const POLL_ACTIVE_MS = 4000;
export const POLL_IDLE_MS = 20000;

export type RepaintData = { view: RepaintView; jobs: DramaJob[] };

export function useRepaint(pid: string | null, load: (pid: string, signal: AbortSignal) => Promise<RepaintData>) {
    const [data, setData] = useState<RepaintData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const loadRef = useRef(load);
    loadRef.current = load;
    const tick = useRef(0);

    const refresh = useCallback(async () => {
        if (!pid) return;
        const controller = new AbortController();
        const mine = ++tick.current;
        setLoading(true);
        try {
            const next = await loadRef.current(pid, controller.signal);
            if (mine === tick.current) {
                setData(next);
                setError(null);
            }
        } catch (e) {
            if (mine === tick.current && !controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
        } finally {
            if (mine === tick.current) setLoading(false);
        }
    }, [pid]);

    useEffect(() => {
        setData(null);
        setError(null);
        if (!pid) return;
        void refresh();
    }, [pid, refresh]);

    const active = (data?.jobs ?? []).some(isActiveJob) || data?.view.current?.status === "importing" || data?.view.current?.status === "generating";
    useEffect(() => {
        if (!pid) return;
        const t = setTimeout(() => void refresh(), active ? POLL_ACTIVE_MS : POLL_IDLE_MS);
        return () => clearTimeout(t);
    }, [pid, data, active, refresh]);

    return { data, error, loading, active, refresh };
}

// fastai: 失败分析弹窗的全局开关。弹窗挂在应用根部，失败卡片被移除或画布节点重绘时不会跟着消失。
import { useEffect, useRef, useSyncExternalStore } from "react";
import { create } from "zustand";

import type { FailureAnalysisRequest } from "@/lib/failure-analysis-fastai";

type FailureAnalysisStore = { request: FailureAnalysisRequest | null };

export const useFailureAnalysisStore = create<FailureAnalysisStore>()(() => ({ request: null }));

/** 任何页面都可以直接调用：传入提示词、失败原因和采用后的处理。 */
export function openFailureAnalysis(request: FailureAnalysisRequest) {
    useFailureAnalysisStore.setState({ request });
}

export function closeFailureAnalysis() {
    useFailureAnalysisStore.setState({ request: null });
}

export const STALE_FAILURE_MESSAGE = "这条失败记录已经变化，请复制提示词后手动使用。";

/**
 * 让深层的失败卡片拿到页面的处理函数，不用在上游组件里逐层加参数。
 * 页面调用 useRegister 登记一次，卡片按钮用 useAvailable / open。
 */
export function createFailureAnalysisBridge<T>() {
    type Handler = (target: T) => FailureAnalysisRequest | null;
    let current: { handler: Handler } | null = null;
    const listeners = new Set<() => void>();
    const emit = () => listeners.forEach((listener) => listener());
    const subscribe = (listener: () => void) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
    };

    return {
        useRegister(handler: Handler) {
            const entryRef = useRef({ handler });
            // 每次渲染后换成最新处理函数，采用时用的是当下的页面状态，不是打开弹窗时的旧状态。
            useEffect(() => {
                entryRef.current.handler = handler;
            });
            useEffect(() => {
                const entry = entryRef.current;
                current = entry;
                emit();
                return () => {
                    if (current !== entry) return;
                    current = null;
                    emit();
                };
            }, []);
        },
        useAvailable() {
            return useSyncExternalStore(
                subscribe,
                () => Boolean(current),
                () => false,
            );
        },
        open(target: T) {
            const request = current?.handler(target);
            if (!request) return;
            openFailureAnalysis({
                ...request,
                onAdopt:
                    request.onAdopt &&
                    ((prompt, options) => {
                        const latest = current?.handler(target);
                        return latest?.onAdopt ? latest.onAdopt(prompt, options) : STALE_FAILURE_MESSAGE;
                    }),
            });
        },
    };
}

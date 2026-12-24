// fastai: 失败分析弹窗的全局开关。弹窗挂在应用根部，失败卡片被移除或画布节点重绘时不会跟着消失。
import { useEffect, useRef, useSyncExternalStore } from "react";
import { create } from "zustand";

import { promptFingerprint, type FailureAnalysisRequest } from "@/lib/failure-analysis-fastai";

type FailureAnalysisStore = { request: FailureAnalysisRequest | null };

export const useFailureAnalysisStore = create<FailureAnalysisStore>()(() => ({ request: null }));

/** 任何页面都可以直接调用：传入提示词、失败原因和采用后的处理。 */
export function openFailureAnalysis(request: FailureAnalysisRequest) {
    useFailureAnalysisStore.setState({ request });
}

export function closeFailureAnalysis() {
    useFailureAnalysisStore.setState({ request: null });
}

const ADOPTED_KEY = "fastai-failure-adopted-prompts";
const ADOPTED_LIMIT = 50;

function adoptedPrompts(): string[] {
    try {
        const value: unknown = JSON.parse(window.sessionStorage.getItem(ADOPTED_KEY) || "[]");
        return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
    } catch {
        return [];
    }
}

/** 记下采用过的优化结果（只存指纹）。它再次审核失败时，直接换成整体精简。 */
export function rememberAdoptedPrompt(prompt: string) {
    try {
        const next = [promptFingerprint(prompt), ...adoptedPrompts()];
        window.sessionStorage.setItem(ADOPTED_KEY, JSON.stringify([...new Set(next)].slice(0, ADOPTED_LIMIT)));
    } catch {
        // 存储不可用时只是不会自动切换，用户仍可手动点「整体精简」。
    }
}

export function wasPromptAdopted(prompt: string) {
    return adoptedPrompts().includes(promptFingerprint(prompt));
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

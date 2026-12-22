import { useEffect, useState } from "react";
import { getResourceAccess, resolveResourceAccessURL, resourceIdFromStorageKey, type ResourceAccess } from "@/services/api/resources";

// fastai: 创作页结果网格改用后端缩略图（长边 512 的 JPEG）展示。
// 2K 出图单张约 6 MB，一次四张整图下载在慢网络上常被中途断开（nginx 记 200 但只发出一小段），
// 浏览器就显示「图片加载失败」。原图只在点开预览、下载、加到画布时才用，这里只换网格里 <img> 的地址。
// 缩略图结果出来前不给 <img> 地址，免得浏览器先把原图拉下来。

const pendingPollLimit = 5;
const generatingReasons = new Set(["thumbnail_processing", "thumbnail_queue_full"]);

type ThumbnailAccess = Pick<ResourceAccess, "actualVariant" | "url" | "refreshAt" | "expiresAt" | "fallbackReason">;

export type CreationThumbnailPoll = {
    /** 网格用的地址："" 表示还在等缩略图，"original" 表示这张图没有缩略图、用原图，其它是缩略图地址。 */
    display: string;
    /** 下次重新取地址的延迟；null 表示不再取。 */
    delay: number | null;
    /** 缩略图正在生成：下次要跳过访问地址缓存，否则一直拿到回落原图的那份。 */
    generating: boolean;
};

export function creationThumbnailPollFastai(access: ThumbnailAccess, pendingAttempts: number, now = Date.now()): CreationThumbnailPoll {
    if (access.actualVariant === "thumbnail") {
        const next = Date.parse(access.refreshAt || access.expiresAt || "");
        return { display: resolveResourceAccessURL(access.url), delay: Number.isFinite(next) ? Math.max(10_000, next - now) : 4 * 60_000, generating: false };
    }
    const generating = generatingReasons.has(access.fallbackReason || "");
    // 不需要或生成失败的缩略图（小图、超大图、解码失败）直接用原图；还在生成的最多等几轮。
    if (!generating || pendingAttempts >= pendingPollLimit) return { display: "original", delay: null, generating: false };
    const next = Date.parse(access.refreshAt || "");
    return { display: "", delay: Number.isFinite(next) ? Math.max(2_000, next - now) : 3_000, generating: true };
}

export function useCreationResultThumbnailsFastai(storageKeys: string[], enabled: boolean) {
    const [displays, setDisplays] = useState<Record<string, string>>({});
    const [failed, setFailed] = useState<Record<string, boolean>>({});
    const signature = storageKeys.join("|");

    useEffect(() => {
        if (!enabled) return;
        let active = true;
        const timers: ReturnType<typeof setTimeout>[] = [];
        const setDisplay = (storageKey: string, display: string) => setDisplays((current) => (current[storageKey] === display ? current : { ...current, [storageKey]: display }));
        const load = async (storageKey: string, pendingAttempts: number, forceRefresh: boolean): Promise<void> => {
            try {
                const access = await getResourceAccess(storageKey, "display", "thumbnail", "", { forceRefresh });
                if (!active) return;
                const poll = creationThumbnailPollFastai(access, pendingAttempts);
                if (poll.display) setDisplay(storageKey, poll.display);
                if (poll.delay === null) return;
                timers.push(setTimeout(() => void load(storageKey, poll.generating ? pendingAttempts + 1 : 0, poll.generating), poll.delay));
            } catch {
                // 缩略图地址取不到时网格用原图，不影响结果展示。
                if (active) setDisplay(storageKey, "original");
            }
        };
        for (const storageKey of storageKeys) {
            if (resourceIdFromStorageKey(storageKey)) void load(storageKey, 0, false);
        }
        return () => {
            active = false;
            timers.forEach((timer) => clearTimeout(timer));
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 只按结果 storageKey 列表变化重取。
    }, [enabled, signature]);

    return {
        /** 网格 <img> 的地址；返回 undefined 时先不加载（等缩略图）。 */
        gridSrc: (storageKey: string, originalUrl: string): string | undefined => {
            if (!enabled || !resourceIdFromStorageKey(storageKey) || failed[storageKey]) return originalUrl;
            const display = displays[storageKey];
            if (!display) return undefined;
            return display === "original" ? originalUrl : display;
        },
        usingThumbnail: (storageKey: string) => Boolean(enabled && !failed[storageKey] && displays[storageKey] && displays[storageKey] !== "original"),
        // 缩略图本身加载失败时退回原图，不直接显示失败。
        markThumbnailFailed: (storageKey: string) => setFailed((current) => (current[storageKey] ? current : { ...current, [storageKey]: true })),
    };
}

import { useEffect, useState } from "react";
import { getResourceAccess, resolveResourceAccessURL, resourceIdFromStorageKey, type ResourceAccess } from "@/services/api/resources";

// fastai: 创作页结果网格改用后端缩略图（长边 512 的 JPEG）展示。
// 2K 出图单张约 6 MB，一次四张整图下载在慢网络上常被中途断开（nginx 记 200 但只发出一小段），
// 浏览器就显示「图片加载失败」。原图只在点开预览、下载、加到画布时才用，这里只换网格里 <img> 的地址。

const pendingPollLimit = 5;

export type CreationThumbnailPoll = {
    /** 缩略图已生成时的展示地址；还没生成时为空，网格继续用原图。 */
    url: string;
    /** 下次重新取地址的延迟；null 表示不再取（缩略图迟迟生成不了就一直用原图）。 */
    delay: number | null;
    /** 缩略图还没生成：下次要跳过访问地址缓存，否则会一直拿到回落原图的那份。 */
    pending: boolean;
};

export function creationThumbnailPollFastai(access: Pick<ResourceAccess, "actualVariant" | "url" | "refreshAt" | "expiresAt">, pendingAttempts: number, now = Date.now()): CreationThumbnailPoll {
    const pending = access.actualVariant !== "thumbnail";
    const url = pending ? "" : resolveResourceAccessURL(access.url);
    if (pending && pendingAttempts >= pendingPollLimit) return { url, delay: null, pending };
    const next = Date.parse(access.refreshAt || access.expiresAt || "");
    const floor = pending ? 2_000 : 10_000;
    const delay = Number.isFinite(next) ? Math.max(floor, next - now) : pending ? 3_000 : 4 * 60_000;
    return { url, delay, pending };
}

export function useCreationResultThumbnailsFastai(storageKeys: string[], enabled: boolean) {
    const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
    const [failed, setFailed] = useState<Record<string, boolean>>({});
    const signature = storageKeys.join("|");

    useEffect(() => {
        if (!enabled) return;
        let active = true;
        const timers: ReturnType<typeof setTimeout>[] = [];
        const load = async (storageKey: string, pendingAttempts: number, forceRefresh: boolean): Promise<void> => {
            try {
                const access = await getResourceAccess(storageKey, "display", "thumbnail", "", { forceRefresh });
                if (!active) return;
                const poll = creationThumbnailPollFastai(access, pendingAttempts);
                if (poll.url) setThumbnails((current) => (current[storageKey] === poll.url ? current : { ...current, [storageKey]: poll.url }));
                if (poll.delay === null) return;
                timers.push(setTimeout(() => void load(storageKey, poll.pending ? pendingAttempts + 1 : 0, poll.pending), poll.delay));
            } catch {
                // 缩略图地址取不到时网格继续用原图，不影响结果展示。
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
        thumbnailFor: (storageKey: string) => (failed[storageKey] ? "" : thumbnails[storageKey] || ""),
        // 缩略图本身加载失败时退回原图，不直接显示失败。
        markThumbnailFailed: (storageKey: string) => setFailed((current) => (current[storageKey] ? current : { ...current, [storageKey]: true })),
    };
}

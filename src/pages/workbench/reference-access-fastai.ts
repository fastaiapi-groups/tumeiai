// fastai: 从素材库、作品里选参考素材时取预览地址；把「素材没了」和「网络没连上」分开，慢网时不误报素材不存在。
import { ApiError } from "@/services/api/request";
import { workbenchResourceDisplayURL } from "@/services/api/workbench";

type Item = { resourceId: string; kind: "image" | "video" | "audio"; name: string };

const GONE = new Set([403, 404, 410]);

function isGone(error: unknown) {
    const source = error instanceof ApiError ? error : error instanceof Error ? error.cause : undefined; // 资源地址读取会把原始错误放在 cause 里
    return source instanceof ApiError && GONE.has(source.status ?? source.code ?? 0);
}

export async function resolveReferenceItems<T extends Item>(items: T[], resolve: typeof workbenchResourceDisplayURL = workbenchResourceDisplayURL) {
    const available: Array<T & { previewUrl: string }> = [];
    let missing = 0;
    let unreachable = 0;
    const results = await Promise.all(
        items.map(async (item) => {
            const variant = item.kind === "image" ? "thumbnail" : "original";
            // 网络原因失败的再试一次。
            const load = () => resolve(item.resourceId, variant);
            return load()
                .catch((error) => (isGone(error) ? Promise.reject(error) : load()))
                .then((previewUrl) => ({ previewUrl }))
                .catch((error: unknown) => ({ error }));
        }),
    );
    results.forEach((result, index) => {
        if ("previewUrl" in result) available.push({ ...items[index], previewUrl: result.previewUrl });
        else if (isGone(result.error)) missing++;
        else unreachable++;
    });
    const notice = [missing ? `${missing} 个素材已不存在，未添加` : "", unreachable ? `网络不稳定，${unreachable} 个素材没读取到，请稍后再选一次` : ""].filter(Boolean).join("；");
    return { available, notice };
}

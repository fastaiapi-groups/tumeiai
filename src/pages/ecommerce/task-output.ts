import type { GenerationTask } from "@/services/api/task-center";
import { parseBackendGenerationResult } from "@/services/api/generation-task";
import { resourceIdFromStorageKey } from "@/services/api/resources";

type TaskImage = NonNullable<ReturnType<typeof parseBackendGenerationResult>["images"]>[number];

/** 任务返回的全部图片；一次可能多张（如 midjourney 一次 4 张）。结果无法解析时为空。 */
export function commerceTaskImages(task?: GenerationTask): TaskImage[] {
    if (!task) return [];
    try {
        return parseBackendGenerationResult(task)?.images || [];
    } catch {
        return [];
    }
}

/** 作品选用的那张：与作品记录的 resourceId 对得上的那张，否则默认第一张。 */
export function commerceChosenImage(task: GenerationTask | undefined, chosenResourceId?: string): TaskImage | undefined {
    const images = commerceTaskImages(task);
    if (chosenResourceId) {
        const chosen = images.find((image) => resourceIdFromStorageKey(image.storageKey) === chosenResourceId);
        if (chosen) return chosen;
    }
    return images[0];
}

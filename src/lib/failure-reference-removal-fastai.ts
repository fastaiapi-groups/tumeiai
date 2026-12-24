// fastai: 采用优化后的提示词时，把不再需要的参考图一起移除。这里只算编号，不读写页面状态。
// 工作台恢复任务素材后按整体顺序命名为「图片 1、图片 2、视频 3…」，编号就是素材在列表里的位置。

export type FailureReferenceImage = {
    /** 在全部参考素材里的位置，从 1 开始，与提示词里的 @图片 N 对应。 */
    ordinal: number;
    resourceId: string;
};

const NUMBERED_MENTION = /@(图片|视频|音频)\s*(\d+)/g;
const FILE_MENTION = /@[^\n@，。；、：]{1,40}?\.(?:png|jpe?g|webp|gif|bmp)/gi;

function mentionedImages(prompt: string) {
    return new Set([...prompt.matchAll(NUMBERED_MENTION)].filter((match) => match[1] === "图片").map((match) => Number(match[2])));
}

/** 原提示词提到、优化后不再提到的图，默认勾选移除。 */
export function droppedReferenceImages(original: string, optimized: string, images: FailureReferenceImage[]) {
    const before = mentionedImages(original);
    const after = mentionedImages(optimized);
    return images.map((image) => image.ordinal).filter((ordinal) => before.has(ordinal) && !after.has(ordinal));
}

/** 用文件名引用的图对不上编号，只能提示用户自己选。 */
export function droppedFileMentions(original: string, optimized: string) {
    return [...new Set(original.match(FILE_MENTION) || [])].filter((mention) => !optimized.includes(mention));
}

export function stillMentionedImages(prompt: string, removed: number[]) {
    const mentioned = mentionedImages(prompt);
    return removed.filter((ordinal) => mentioned.has(ordinal));
}

/** 移除素材后重排编号：留下的引用跟着新位置走，被移除的引用从提示词里去掉。 */
export function renumberReferenceMentions(prompt: string, removed: number[]) {
    if (!removed.length) return prompt;
    const gone = new Set(removed);
    return prompt.replace(NUMBERED_MENTION, (mention, label: string, value: string) => {
        const ordinal = Number(value);
        if (gone.has(ordinal)) return "";
        const shift = removed.filter((item) => item < ordinal).length;
        return shift ? `@${label} ${ordinal - shift}` : mention;
    });
}

/**
 * 从刚恢复的素材里移除选中的图并重新命名。
 * 素材与任务记录对不上（恢复失败、用户已经改过）时返回 null，不能误删当前面板里的其他素材。
 */
export function removeRestoredReferences<T extends { resourceId?: string; name: string }>(current: T[], expectedIds: string[], removed: number[]): T[] | null {
    if (current.length !== expectedIds.length || current.some((item, index) => item.resourceId !== expectedIds[index])) return null;
    if (!removed.length) return current;
    const gone = new Set(removed);
    return current.filter((_, index) => !gone.has(index + 1)).map((item, index) => ({ ...item, name: item.name.replace(/\d+$/, String(index + 1)) }));
}

// fastai: 创作页图片模式下，用户没有手动选过比例时跟随参考图（附件或「用作参考图」加入的上一张结果）。
// 只换成型号声明的比例/像素预设，不把 auto 发给上游；报价、提交和底部芯片共用同一结果。

import { useEffect, useMemo, useState } from "react";
import { referenceImageSizeSelection, type ImageDimensions, type ImageSizeSelection } from "@/lib/canvas/canvas-reference-image-size";
import type { AiConfig } from "@/stores/use-config-store";
import type { CreationAttachment, CreationMode } from "./creation-assets";
import { isImageAttachment } from "./creation-conversations";

export type FastaiCreationImageSizeSource = "user" | "default";
export type FastaiCreationImageSizeValues = { size: string; quality: string; imageResolution: string };
export type FastaiCreationReferenceFollow = { reference: ImageDimensions; selection: ImageSizeSelection };

function validDimensions(width: unknown, height: unknown): ImageDimensions | undefined {
    return typeof width === "number" && typeof height === "number" && Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 ? { width, height } : undefined;
}

/** 按附件顺序取第一张有尺寸的参考图；附件没带宽高时用页面实测的尺寸。 */
export function fastaiCreationReferenceDimensions(attachments: CreationAttachment[], measured: Record<string, ImageDimensions> = {}): ImageDimensions | undefined {
    for (const attachment of attachments) {
        if (!isImageAttachment(attachment)) continue;
        const dimensions = validDimensions(attachment.width, attachment.height) || measured[attachment.id];
        if (dimensions) return dimensions;
    }
    return undefined;
}

/** 返回 undefined 表示不跟随：非图片模式、用户手动选过比例、没有参考图或型号没有可选比例。 */
export function fastaiCreationReferenceFollow(input: {
    mode: CreationMode;
    source: FastaiCreationImageSizeSource;
    config: AiConfig;
    model: string;
    reference: ImageDimensions | undefined;
    current: FastaiCreationImageSizeValues;
}): FastaiCreationReferenceFollow | undefined {
    if (input.mode !== "image" || input.source === "user" || !input.reference || !input.model) return undefined;
    const selection = referenceImageSizeSelection(input.config, input.model, input.reference, input.current);
    return selection ? { reference: input.reference, selection } : undefined;
}

export function fastaiApplyReferenceFollow(current: FastaiCreationImageSizeValues, follow: FastaiCreationReferenceFollow | undefined): FastaiCreationImageSizeValues {
    if (!follow) return current;
    return {
        size: follow.selection.size,
        quality: follow.selection.quality || current.quality,
        imageResolution: follow.selection.imageResolution || current.imageResolution,
    };
}

/** 底部尺寸芯片的前缀提示。 */
export function fastaiReferenceFollowSummary(summary: string, following: boolean | undefined) {
    return following ? `跟随参考图 · ${summary}` : summary;
}

/** 附件里缺宽高的图片（如未入素材库的生成结果）在浏览器里实测一次尺寸。 */
function useMeasuredAttachmentDimensions(attachments: CreationAttachment[], enabled: boolean) {
    const [measured, setMeasured] = useState<Record<string, ImageDimensions>>({});
    const pending = useMemo(() => (enabled ? attachments.filter((item) => isImageAttachment(item) && !validDimensions(item.width, item.height) && !measured[item.id] && item.previewUrl) : []), [attachments, enabled, measured]);
    useEffect(() => {
        if (typeof Image === "undefined" || !pending.length) return;
        const images = pending.map((attachment) => {
            const image = new Image();
            image.onload = () => {
                const dimensions = validDimensions(image.naturalWidth, image.naturalHeight);
                if (dimensions) setMeasured((current) => (current[attachment.id] ? current : { ...current, [attachment.id]: dimensions }));
            };
            image.src = attachment.previewUrl;
            return image;
        });
        return () => {
            for (const image of images) image.onload = null;
        };
    }, [pending]);
    return measured;
}

/**
 * 比例来源：页面默认值与记住的偏好算 default，用户在本页手动选比例后算 user。
 * 切换模式或型号时恢复 default，由新型号重新决定是否跟随。
 */
export function useFastaiCreationReferenceRatio(input: { mode: CreationMode; config: AiConfig; model: string; attachments: CreationAttachment[]; current: FastaiCreationImageSizeValues }) {
    const { mode, config, model, attachments, current } = input;
    const [source, setSource] = useState<FastaiCreationImageSizeSource>("default");
    const resetKey = `${mode}\n${model}`;
    const [sourceKey, setSourceKey] = useState(resetKey);
    if (sourceKey !== resetKey) {
        setSourceKey(resetKey);
        setSource("default");
    }
    const enabled = mode === "image" && source !== "user";
    const measured = useMeasuredAttachmentDimensions(attachments, enabled);
    const reference = useMemo(() => (enabled ? fastaiCreationReferenceDimensions(attachments, measured) : undefined), [attachments, enabled, measured]);
    const { size, quality, imageResolution } = current;
    const follow = useMemo(() => fastaiCreationReferenceFollow({ mode, source, config, model, reference, current: { size, quality, imageResolution } }), [config, imageResolution, mode, model, quality, reference, size, source]);
    const values = useMemo(() => fastaiApplyReferenceFollow({ size, quality, imageResolution }, follow), [follow, imageResolution, quality, size]);
    return { values, following: Boolean(follow), markUserRatio: () => setSource("user") };
}

import { describe, expect, test } from "bun:test";

import { defaultModelCapabilityConfig, type ImageCapabilityConfig } from "../src/lib/model-capabilities";
import type { CreationAttachment } from "../src/pages/create/creation-assets";
import { fastaiApplyReferenceFollow, fastaiCreationReferenceDimensions, fastaiCreationReferenceFollow, fastaiReferenceFollowSummary } from "../src/pages/create/creation-reference-ratio-fastai";
import { defaultConfig, type AiConfig } from "../src/stores/use-config-store";

const MODEL = "relay::seedream-test";

function imageConfig(configure: (image: ImageCapabilityConfig) => void): AiConfig {
    const capabilityConfig = defaultModelCapabilityConfig(undefined, "seedream-test");
    configure(capabilityConfig.image!);
    return {
        ...defaultConfig,
        channels: [
            {
                id: "relay",
                name: "中转渠道",
                baseUrl: "https://api.example.com",
                apiKey: "test-key",
                apiFormat: "openai",
                models: ["seedream-test"],
                modelCosts: [{ model: "seedream-test", capability: "image", billingMode: "fixed_request", unitPriceMicrocredits: 1, capabilityConfig }],
            },
        ],
        models: [MODEL],
        imageModels: [MODEL],
        imageModel: MODEL,
        model: MODEL,
    };
}

// seedream 类：关闭分辨率参数，只有 1k/2k/4k 三组像素预设。
const pixelPresetConfig = imageConfig((image) => {
    image.size = { parameter: "size", values: ["1024x1024", "1280x720", "720x1280", "2048x2048", "2560x1440", "1440x2560", "4096x4096", "4096x2304", "2304x4096"], default: "2048x2048", allowCustom: false };
    image.resolution = { ...image.resolution, supported: false };
});

const aspectRatioConfig = imageConfig((image) => {
    image.size = { parameter: "aspect_ratio", values: ["1:1", "16:9", "9:16"], default: "1:1", allowCustom: false };
    image.quality = { supported: true, values: ["1k", "2k", "4k"], default: "1k" };
});

function image(id: string, width?: number, height?: number): CreationAttachment {
    return { id, name: id, type: "image/png", dataUrl: `https://example.com/${id}.png`, previewUrl: `https://example.com/${id}.png`, width, height } as CreationAttachment;
}

const audio = { id: "a", name: "a", type: "audio/mpeg", url: "https://example.com/a.mp3", previewUrl: "" } as CreationAttachment;

describe("创作页比例跟随参考图（fastai）", () => {
    test("多张参考图取第一张有尺寸的图片，缺宽高时用实测尺寸", () => {
        expect(fastaiCreationReferenceDimensions([audio, image("x"), image("y", 1080, 1920), image("z", 1920, 1080)])).toEqual({ width: 1080, height: 1920 });
        expect(fastaiCreationReferenceDimensions([image("x"), image("y", 1080, 1920)], { x: { width: 1920, height: 1080 } })).toEqual({ width: 1920, height: 1080 });
        expect(fastaiCreationReferenceDimensions([audio, image("x")])).toBeUndefined();
    });

    test("像素预设型号按参考图挑同档位的像素尺寸", () => {
        const follow = fastaiCreationReferenceFollow({
            mode: "image",
            source: "default",
            config: pixelPresetConfig,
            model: MODEL,
            reference: { width: 1080, height: 1920 },
            current: { size: "2048x2048", quality: "auto", imageResolution: "auto" },
        });
        expect(follow?.selection).toEqual({ size: "1440x2560" });
        expect(fastaiApplyReferenceFollow({ size: "2048x2048", quality: "auto", imageResolution: "auto" }, follow)).toEqual({ size: "1440x2560", quality: "auto", imageResolution: "auto" });
    });

    test("比例协议沿用当前分辨率档", () => {
        const follow = fastaiCreationReferenceFollow({ mode: "image", source: "default", config: aspectRatioConfig, model: MODEL, reference: { width: 1080, height: 1920 }, current: { size: "16:9", quality: "2k", imageResolution: "auto" } });
        expect(fastaiApplyReferenceFollow({ size: "16:9", quality: "2k", imageResolution: "auto" }, follow)).toEqual({ size: "9:16", quality: "2k", imageResolution: "auto" });
    });

    test("用户手动选过比例、非图片模式或没有参考图时保持原值", () => {
        const base = { config: pixelPresetConfig, model: MODEL, current: { size: "2048x2048", quality: "auto", imageResolution: "auto" } };
        expect(fastaiCreationReferenceFollow({ ...base, mode: "image", source: "user", reference: { width: 1080, height: 1920 } })).toBeUndefined();
        expect(fastaiCreationReferenceFollow({ ...base, mode: "video", source: "default", reference: { width: 1080, height: 1920 } })).toBeUndefined();
        expect(fastaiCreationReferenceFollow({ ...base, mode: "image", source: "default", reference: undefined })).toBeUndefined();
        expect(fastaiApplyReferenceFollow(base.current, undefined)).toBe(base.current);
    });

    test("底部芯片在跟随时带提示", () => {
        expect(fastaiReferenceFollowSummary("9:16 · 2K", true)).toBe("跟随参考图 · 9:16 · 2K");
        expect(fastaiReferenceFollowSummary("16:9", false)).toBe("16:9");
    });
});

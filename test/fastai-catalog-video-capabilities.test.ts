import { describe, expect, test } from "bun:test";

import { mergeFetchedChannelModelCosts, sanitizeChannelModelCatalogItem } from "../src/lib/channel-model-catalog";
import { applyFastaiCatalogVideoCapabilities, sanitizeFastaiCatalogVideoCapabilities } from "../src/lib/fastai-catalog-video-capabilities";
import { defaultModelCapabilityConfig } from "../src/lib/model-capabilities";
import { videoReferenceTotalLimit } from "../src/pages/workbench/reference-total-fastai";
import { createModelChannel } from "../src/stores/use-config-store";

const wanCatalog = sanitizeChannelModelCatalogItem({
    id: "wan-4.0-happywan-item",
    modelType: "video",
    videoCapabilities: {
        seconds: { min: 4, max: 45 },
        resolutions: ["480p", "720p", "1080p"],
        defaultResolution: "480p",
        ratios: ["16:9", "9:16", "1:1"],
        images: { min: 0, max: 50 },
        videos: { min: 0, max: 10 },
        audios: { min: 0, max: 10 },
        firstFrame: true,
        lastFrame: true,
        hybrid: false,
        maxInputChars: 25000,
    },
})!;

describe("fastai catalog video capabilities", () => {
    test("new custom-channel video model follows upstream video_capabilities", () => {
        const channel = createModelChannel({ id: "tumei", baseUrl: "https://example.com/v1", apiKey: "fixture", interfaceType: "newapi" });
        const [cost] = mergeFetchedChannelModelCosts(channel, [wanCatalog]);
        const video = cost!.capabilityConfig!.video!;
        expect(cost!.capability).toBe("video");
        expect(video.duration).toEqual({ selection: "range", min: 4, max: 45, step: 1, default: 6 });
        expect(video.resolutions).toEqual(["480p", "720p", "1080p"]);
        expect(video.defaultResolution).toBe("480p");
        expect(video.ratios).toEqual(["16:9", "9:16", "1:1"]);
        expect(video.references.maxImages).toBe(50);
        expect(video.references.maxVideos).toBe(10);
        expect(video.references.framesExclusive).toBe(true);
        expect(video.references.promptMaxChars).toBe(25000);
        expect(video.operations).toEqual(["text_to_video", "image_to_video", "reference_to_video", "audio_to_video"]);
    });

    test("a separate frame prompt limit follows upstream and is cleared when no longer declared", () => {
        const video = defaultModelCapabilityConfig("newapi", wanCatalog.id).video!;
        const apply = (extra: Record<string, unknown>) => applyFastaiCatalogVideoCapabilities(video, sanitizeFastaiCatalogVideoCapabilities({ ...wanCatalog.videoCapabilities, ...extra })!);
        apply({ maxInputChars: 15000, frameMaxInputChars: 5000 });
        expect(video.references).toMatchObject({ promptMaxChars: 15000, framePromptMaxChars: 5000 });
        apply({ maxInputChars: 15000 });
        expect(video.references.framePromptMaxChars).toBeUndefined();
    });

    test("a combined reference limit follows upstream and a manual one survives when upstream declares none", () => {
        const video = defaultModelCapabilityConfig("newapi", wanCatalog.id).video!;
        const apply = (extra: Record<string, unknown>) => applyFastaiCatalogVideoCapabilities(video, sanitizeFastaiCatalogVideoCapabilities({ ...wanCatalog.videoCapabilities, ...extra })!);
        apply({});
        expect(videoReferenceTotalLimit(video.references)).toBe(70);
        apply({ maxReferences: 12 });
        expect(video.references.maxTotalReferences).toBe(12);
        expect(videoReferenceTotalLimit(video.references)).toBe(12);
        apply({});
        expect(video.references.maxTotalReferences).toBe(12);
        expect(videoReferenceTotalLimit({ maxImages: 5, maxVideos: 0, maxAudios: 0, maxTotalReferences: 12 })).toBe(5);
    });

    test("existing default 15s profile is refreshed from upstream on re-fetch", () => {
        const stale = defaultModelCapabilityConfig("newapi", wanCatalog.id);
        expect(stale.video!.duration.max).toBe(15);
        const channel = createModelChannel({
            id: "tumei",
            baseUrl: "https://example.com/v1",
            apiKey: "fixture",
            interfaceType: "newapi",
            modelCosts: [{ model: wanCatalog.id, capability: "video", protocol: "newapi", billingMode: "fixed_request", unitPriceMicrocredits: 0, capabilityConfig: stale }],
        });
        const [cost] = mergeFetchedChannelModelCosts(channel, [wanCatalog]);
        expect(cost!.capabilityConfig!.video!.duration.max).toBe(45);
        expect(cost!.capabilityConfig!.video!.resolutions).not.toContain("2160p");
    });

    test("enum seconds and invalid declarations", () => {
        const fixed = sanitizeChannelModelCatalogItem({ id: "fixed", videoCapabilities: { seconds: { values: [10, 5, 5] }, resolutions: ["720p"] } })!;
        expect(fixed.videoCapabilities?.seconds).toEqual({ values: [5, 10] });
        const invalid = sanitizeChannelModelCatalogItem({ id: "broken", videoCapabilities: { seconds: { min: 0, max: 0 } } })!;
        expect(invalid.videoCapabilities).toBeUndefined();
        const huge = sanitizeChannelModelCatalogItem({ id: "huge", videoCapabilities: { seconds: { min: 4, max: 10 }, maxInputChars: 2_000_000 } })!;
        expect(huge.videoCapabilities?.maxInputChars).toBeUndefined();
    });
});

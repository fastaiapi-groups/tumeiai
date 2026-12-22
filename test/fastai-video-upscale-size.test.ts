import { describe, expect, test } from "bun:test";

import { fastaiUpscaleOutputSize } from "../src/lib/fastai-video-upscale-size";

describe("fastaiUpscaleOutputSize", () => {
    test("取不超过放大结果的最近偶数，与后端一致", () => {
        expect(fastaiUpscaleOutputSize(854, 480, 1.5)).toEqual({ width: 1280, height: 720 });
        expect(fastaiUpscaleOutputSize(480, 854, 1.5)).toEqual({ width: 720, height: 1280 });
        expect(fastaiUpscaleOutputSize(480, 854, 2)).toEqual({ width: 960, height: 1708 });
        expect(fastaiUpscaleOutputSize(864, 480, 2)).toEqual({ width: 1728, height: 960 });
    });

    test("放大后不足 2 像素时不可用", () => {
        expect(fastaiUpscaleOutputSize(1, 1, 1.5)).toBeNull();
        expect(fastaiUpscaleOutputSize(0, 480, 2)).toBeNull();
    });
});

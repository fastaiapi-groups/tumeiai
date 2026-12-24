import { expect, test } from "bun:test";
import type { ImageCapabilityConfig } from "@/lib/model-capabilities";
import { commerceImageSizeSupported } from "@/pages/ecommerce/image-size-support-fastai";

const profile = (values: string[], allowCustom: boolean) => ({ size: { parameter: "size", values, default: "1024x1024", allowCustom } }) as unknown as ImageCapabilityConfig;

test("不限尺寸的模型接受任何尺寸，有列表的模型只认列表", () => {
    expect(commerceImageSizeSupported(profile([], true), "1024x1024")).toBe(true);
    expect(commerceImageSizeSupported(profile(["1:1"], false), "1:1")).toBe(true);
    expect(commerceImageSizeSupported(profile(["1:1"], false), "1024x1024")).toBe(false);
});

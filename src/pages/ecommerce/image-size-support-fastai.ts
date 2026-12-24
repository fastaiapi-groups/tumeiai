import type { ImageCapabilityConfig } from "@/lib/model-capabilities";

/** 不限尺寸的模型（allowCustom）没有可选值列表，任何尺寸都算支持；其余模型只认列表里的。 */
export function commerceImageSizeSupported(profile: ImageCapabilityConfig, ratio: string) {
    return Boolean(profile.size.allowCustom) || profile.size.values.includes(ratio);
}

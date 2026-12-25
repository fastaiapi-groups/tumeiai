// fastai: 独立品牌域名（后端返回 customBrand）上的品牌判断与文案替换。这些域名不能出现平台自己的名称和自营入口。
import { PLATFORM_BRAND_EN, PLATFORM_BRAND_ZH } from "@/lib/platform-brand";
import type { PublicAppearance } from "@/services/api/appearance";
import { useAppearanceStore } from "@/stores/use-appearance-store";

/** 当前域名使用独立品牌时返回站名，平台域名返回 undefined。 */
export function customSiteBrand(appearance: PublicAppearance = useAppearanceStore.getState().appearance) {
    return appearance.customBrand ? appearance.brandName : undefined;
}

export function useCustomSiteBrand() {
    return useAppearanceStore((state) => customSiteBrand(state.appearance));
}

/** 写在代码里和内置内容里的平台名换成当前站名；平台域名原样返回。 */
export function siteBrandText(text: string, brand = customSiteBrand()) {
    return brand ? [PLATFORM_BRAND_ZH, PLATFORM_BRAND_EN, "图灵AI"].reduce((value, name) => value.replaceAll(name, () => brand), text) : text;
}

/** 逐层替换对象里的文案；平台域名原样返回同一个对象。 */
export function siteBrandValue<T>(value: T, brand = customSiteBrand()): T {
    if (!brand) return value;
    if (typeof value === "string") return siteBrandText(value, brand) as T;
    if (Array.isArray(value)) return value.map((item) => siteBrandValue(item, brand)) as T;
    if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, siteBrandValue(item, brand)])) as T;
    return value;
}

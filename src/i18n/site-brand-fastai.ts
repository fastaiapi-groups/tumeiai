// fastai: 独立品牌域名上把词条里的平台名换成当前站名。词条在启动时已统一写成平台名，这里在外观解析后再换一次。
import type { i18n as I18nInstance } from "i18next";

import { customSiteBrand, siteBrandValue } from "@/lib/site-brand-fastai";
import { useAppearanceStore } from "@/stores/use-appearance-store";

export function bindSiteBrand(instance: I18nInstance) {
    const originals = new Map<string, object>();
    let applied: string | undefined;
    const apply = () => {
        const brand = customSiteBrand();
        if (!brand || brand === applied) return;
        applied = brand;
        for (const language of Object.keys(instance.store.data)) {
            const original = originals.get(language) ?? (instance.getResourceBundle(language, "translation") as object);
            originals.set(language, original);
            instance.addResourceBundle(language, "translation", siteBrandValue(original, brand), false, true);
        }
        // 已渲染的组件在语言事件里重新取词。
        void instance.changeLanguage(instance.language);
    };
    apply();
    return useAppearanceStore.subscribe(apply);
}

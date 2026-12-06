/** fastai: 开工后也能改视觉风格和对白语言（后端只锁画幅），只影响之后新生成的剧本、参考图和剧情段。 */
import { Select } from "antd";

import { DRAMA_STYLE_CATEGORIES, DRAMA_STYLES } from "@/lib/drama/drama-styles";
import type { DramaSettings } from "@/services/api/drama";

export const DRAMA_LANGUAGES_FASTAI = ["中文普通话", "粤语", "英语", "日语"];

const STYLE_GROUPS = DRAMA_STYLE_CATEGORIES.filter((c) => c.key !== "all" && c.key !== "hot").map((c) => ({
    label: c.label,
    options: DRAMA_STYLES.filter((s) => s.category === c.key).map((s) => ({ value: s.id, label: s.name })),
}));

export function WorkStyleFieldFastai({ settings, onChange }: { settings: DramaSettings; onChange: (next: DramaSettings) => void }) {
    const matched = DRAMA_STYLES.find((s) => s.prompt === settings.stylePrompt) ?? DRAMA_STYLES.find((s) => s.name === settings.styleName);
    const custom = !matched && (settings.styleName || settings.stylePrompt) ? "__current" : undefined;
    return (
        <Select
            size="small"
            className="w-full"
            placeholder="未设置"
            value={matched?.id ?? custom}
            onChange={(id: string) => {
                const style = DRAMA_STYLES.find((s) => s.id === id);
                if (style) onChange({ ...settings, styleName: style.name, stylePrompt: style.prompt });
            }}
            options={custom ? [{ label: "当前", options: [{ value: "__current", label: settings.styleName || "自定义画风" }] }, ...STYLE_GROUPS] : STYLE_GROUPS}
            showSearch
            optionFilterProp="label"
            popupMatchSelectWidth={false}
        />
    );
}

export function WorkLanguageFieldFastai({ settings, onChange }: { settings: DramaSettings; onChange: (next: DramaSettings) => void }) {
    const options = DRAMA_LANGUAGES_FASTAI.includes(settings.language) ? DRAMA_LANGUAGES_FASTAI : [settings.language, ...DRAMA_LANGUAGES_FASTAI].filter(Boolean);
    return <Select size="small" className="w-full" value={settings.language} onChange={(language: string) => onChange({ ...settings, language })} options={options.map((value) => ({ value, label: value }))} />;
}

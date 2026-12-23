import { uiText } from "@/lib/ui-text";
import { groupModelsByDisplayName, isDirectSystemModel, type DisplayModelGroup, type ModelRequirements } from "@/lib/model-selection";
import { compareDisplayMembers, displayGroupComparator } from "./model-display-order";
import { fastaiFullVariantLabel, fastaiPickerFamily } from "./model-picker-variant-fastai";
import { fastaiGroupLabel } from "./model-picker-brand-fastai";
import { fastaiArrangeRows, fastaiMatchesDefaultVideoModel, fastaiModelScore, type FastaiPickerPreference } from "./model-picker-rank-fastai";
import { modelIcon, modelOptionName, PUBLIC_MODEL_CATALOG_ID, resolveModelChannel, type AiConfig } from "@/stores/use-config-store";

export type ModelPickerGroup = {
    key: string;
    label: string;
    icon: string;
    scope: string;
    kind: "product" | "channel";
    models: DisplayModelGroup[];
};

export { isDirectSystemModel } from "@/lib/model-selection";

export function modelPickerRequirements(requirements?: ModelRequirements): ModelRequirements | undefined {
    if (!requirements) return undefined;
    const input = requirements.input;
    const emptyVideoInput = requirements.capability === "video" && input && !input.imageCount && !input.characterCount && !input.videoCount && !input.audioCount;
    // 允许先选参考专用型号，再按该型号的限制添加素材；提交仍检查完整输入合同。
    return { ...requirements, input: emptyVideoInput ? undefined : input, videoSeconds: undefined, imageSize: undefined, options: undefined };
}

export function modelChannelLabel(config: AiConfig, value: string) {
    const channel = resolveModelChannel(config, value);
    const cost = channel.modelCosts?.find((item) => item.model === modelOptionName(value));
    if (channel.scope === "system") return cost?.channelLabel?.trim() || modelOptionName(value);
    return cost?.channelLabel?.trim() || channel.name || "未命名渠道";
}

function modelSortOrder(config: AiConfig, value: string | undefined) {
    if (!value) return 0;
    const cost = resolveModelChannel(config, value).modelCosts?.find((item) => item.model === modelOptionName(value));
    return cost?.sortOrder ?? 0;
}

type ProductFamily = { key: string; label: string; variant: string; standard: boolean };

function productFamily(label: string): ProductFamily | undefined {
    const h3 = /^(?:minimax[\s_-]*)?h3(?:[\s_-]+(.+))?$/i.exec(label);
    if (h3) {
        const edition = h3[1]?.trim();
        return { key: "minimax-h3", label: "MiniMax H3", variant: edition ? (/^u(?:24|32)$/i.test(edition) ? edition.toUpperCase() : edition) : "H3 标准", standard: !edition };
    }
    const versioned = /^(seedance|ltx|wan)[\s_-]*(\d+(?:\.\d+)*)(?:[\s_-]+(.+))?$/i.exec(label);
    if (!versioned) return undefined;
    const brand = versioned[1].toLowerCase();
    const version = brand === "seedance" && !versioned[2].includes(".") ? `${versioned[2]}.0` : versioned[2];
    const name = brand === "seedance" ? "Seedance" : brand === "ltx" ? "LTX" : "Wan";
    return { key: `${brand}-${version}`, label: `${name} ${version}`, variant: versioned[3] ? versioned[3].trim() : "标准版", standard: !versioned[3] };
}

function familyVariantLabel(config: AiConfig, value: string, displayName: string, family: ProductFamily) {
    const channel = resolveModelChannel(config, value);
    const label = channel.modelCosts?.find((item) => item.model === modelOptionName(value))?.channelLabel?.trim();
    const normalized = (text: string) => text.toLowerCase().replace(/[\s_-]+/g, "");
    if (!label || normalized(label) === normalized(displayName) || normalized(label) === normalized(family.variant) || label === "平台服务" || label === "Platform service") return family.variant;
    if (family.key === "minimax-h3" && family.standard) return label;
    return `${family.variant} · ${label}`;
}

// 一级合并同一模型系列；二级保留每个版本/渠道的完整选项 ID，不混用能力与报价。
export function groupModelsForPicker(config: AiConfig, options: string[], preference?: FastaiPickerPreference): ModelPickerGroup[] {
    const groups = new Map<string, ModelPickerGroup>();
    for (const channel of config.channels) {
        const models = options.filter((value) => resolveModelChannel(config, value).id === channel.id);
        const directModels = models.filter((value) => isDirectSystemModel(config, value));
        for (const value of directModels) {
            const cost = channel.modelCosts?.find((item) => item.model === modelOptionName(value));
            const displayName = cost?.displayName?.trim() || "未分类";
            const family = productFamily(displayName) ?? fastaiPickerFamily(cost?.capability, displayName); // fastai: 图片 / 文字型号按品牌或版本前段分系列
            const label = family?.label || displayName;
            const key = JSON.stringify(family ? ["product", "family", family.key] : ["product", label]);
            let group = groups.get(key);
            if (!group) {
                group = { key, label, icon: modelIcon(config, value), scope: "平台服务", kind: "product", models: [] };
                groups.set(key, group);
            }
            if (family) {
                // fastai: 版本名显示完整型号名
                group.models.push({ key: value, label: fastaiFullVariantLabel(familyVariantLabel(config, value, displayName, family), family, displayName), models: [value] });
                continue;
            }
            // fastai: 同一渠道下同名的多个型号各占一行（如按秒 / 按条），不合并成一行再选「型号 / 模式」
            group.models.push({ key: value, label: modelChannelLabel(config, value), models: [value] });
        }
        const otherModels = models.filter((value) => !isDirectSystemModel(config, value));
        if (otherModels.length) {
            const key = JSON.stringify(["channel", channel.id]);
            groups.set(key, {
                key,
                label: channel.scope === "system" ? "系统模型" : channel.name || "未命名渠道",
                icon: modelIcon(config, otherModels[0]),
                scope: channel.id === PUBLIC_MODEL_CATALOG_ID ? "" : "我的模型",
                kind: "channel",
                models: groupModelsByDisplayName(config, otherModels),
            });
        }
    }
    const result = Array.from(groups.values());
    const idFor = (value: string) => resolveModelChannel(config, value).modelCosts?.find((item) => item.model === modelOptionName(value))?.channelModelId ?? value;
    for (const group of result) {
        if (group.kind !== "product") continue;
        if (!group.key.startsWith('["product","family"')) group.models.sort((left, right) => compareDisplayMembers(modelSortOrder(config, left.models[0]), modelSortOrder(config, right.models[0]), idFor(left.models[0]), idFor(right.models[0])));
        group.models = fastaiArrangeRows(config, group.models, preference); // fastai: 后台排序 → 量大稳定，同一型号合并
    }
    // fastai: 后台没排到的系列，量大稳定的在前；分数相同保持原顺序
    const groupScores = new Map(result.map((group) => [group, group.kind === "product" ? group.models.reduce((sum, row) => sum + fastaiModelScore(config, row.models[0]), 0) : 0]));
    const compareScores = (left: ModelPickerGroup, right: ModelPickerGroup) => groupScores.get(right)! - groupScores.get(left)!;
    result.sort(compareScores);
    const order = config.displayGroupOrder ?? [];
    if (order.length) {
        // fastai: 后台未设置分组顺序时保持渠道顺序
        const compareGroups = displayGroupComparator(order);
        const index = new Map(order.map((name, position) => [name, position]));
        result.sort((left, right) => {
            const leftIndex = index.get(left.label);
            const rightIndex = index.get(right.label);
            if (leftIndex === undefined && rightIndex === undefined) {
                if (left.kind === right.kind) return left.kind === "product" ? compareScores(left, right) || compareGroups(left.label, right.label) : 0;
                return left.kind === "product" ? -1 : 1;
            }
            if (leftIndex === undefined) return 1;
            if (rightIndex === undefined) return -1;
            return leftIndex - rightIndex;
        });
    }
    // fastai: 默认视频模型所在的系列排第一
    const defaultIndex = result.findIndex((group) => group.models.some((row) => row.models.some((value) => fastaiMatchesDefaultVideoModel(config, value))));
    if (defaultIndex > 0) result.unshift(...result.splice(defaultIndex, 1));
    // fastai: 排序按后台原名，排完再换成规范的分组名
    return result.map((group) => (group.kind === "product" ? { ...group, label: fastaiGroupLabel(group.label) } : group));
}

export function modelVariantLabel(config: AiConfig, value: string, index: number) {
    const channel = resolveModelChannel(config, value);
    const label = modelChannelLabel(config, value);
    const prefix = `${channel.name} · `;
    return label.startsWith(prefix) ? label.slice(prefix.length) : label === channel.name ? `型号 ${index + 1}` : label;
}

// fastai: 后台设置的默认视频模型：排在选择器第一位；每次后台保存后，把用户当前选择切过去一次。
import { groupModelsForPicker } from "@/lib/model-picker-groups";
import { selectableModelsByCapability, type AiConfig } from "@/stores/use-config-store";
import { fastaiMatchesDefaultVideoModel } from "@/lib/model-picker-rank-fastai";

export type FastaiDefaultVideoModel = { model: string; revision: string };

/** 当前账号能用的默认视频模型；多个渠道都有时取选择器里排最前的一条，没有则返回空串。 */
export function fastaiDefaultVideoModelOption(config: AiConfig) {
    const options = selectableModelsByCapability(config, "video").filter((value) => fastaiMatchesDefaultVideoModel(config, value));
    return groupModelsForPicker(config, options)[0]?.models[0]?.models[0] ?? "";
}

/**
 * 目录刷新后调用。previousModel 是刷新前的选择：
 * - 这一版默认还没应用过：切到默认模型（老用户也切），并记下版本；
 * - 应用过：保留用户自己选的；只有原来的选择已下架时才改用默认模型。
 * 当前账号用不了默认模型时不改选择也不记版本，等能用时再切。
 */
export function fastaiApplyDefaultVideoModel(config: AiConfig, setting: FastaiDefaultVideoModel | undefined, previousModel: string): AiConfig {
    if (!setting) return config;
    const next = { ...config, fastaiDefaultVideoModel: setting.model };
    const target = fastaiDefaultVideoModelOption(next);
    if (!target) return next;
    const applied = config.fastaiDefaultVideoRevision === setting.revision;
    if (applied && config.videoModel === previousModel) return next;
    return { ...next, videoModel: target, fastaiDefaultVideoRevision: setting.revision };
}

// fastai: 失败分析默认使用的文本模型，与用户在对话里选的文本模型无关。
import { modelDisplayName, modelOptionName, type AiConfig } from "@/stores/use-config-store";

export const FAILURE_ANALYSIS_TEXT_MODEL = "deepseek-v4.1-flash-1017";

/** 型号 ID 和展示名都认；当前环境没有这个型号时退回用户自己的文本模型。 */
export function failureAnalysisTextModel(config: AiConfig) {
    return config.textModels.find((value) => modelOptionName(value) === FAILURE_ANALYSIS_TEXT_MODEL) || config.textModels.find((value) => modelDisplayName(config, value) === FAILURE_ANALYSIS_TEXT_MODEL) || config.textModel;
}

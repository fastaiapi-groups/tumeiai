// fastai: 切换语音合成模型时决定沿用哪个音色。
// 允许自定义音色的型号（如 MiniMax speech-2.8）会把任意音色 ID 原样发给上游；
// 若沿用上一个型号的预置音色（如豆包 zh_female_vv_uranus_bigtts），上游会报 voice_not_found。
// 所以只沿用新型号声明过的音色，或不属于任何型号预置表、由用户自己填写的音色 ID（如复刻音色）。

import { doubaoAudioVoiceOptions, miniMaxAudioVoiceOptions, openAIAudioVoiceOptions, qwenAudioVoiceOptions } from "@/lib/audio-generation";
import type { AudioCapabilityConfig } from "@/lib/model-capabilities";

type SpeechVoiceConfig = Pick<AudioCapabilityConfig, "voices" | "defaultVoice" | "allowCustomVoice">;

const builtinPresetVoices = new Set([...openAIAudioVoiceOptions, ...doubaoAudioVoiceOptions, ...miniMaxAudioVoiceOptions, ...qwenAudioVoiceOptions].map((item) => item.value));

export function fastaiSpeechVoiceForModel(current: string, next: SpeechVoiceConfig, allModels: SpeechVoiceConfig[]) {
    const fallback = next.defaultVoice || next.voices?.[0] || "";
    if (!current) return fallback;
    if (next.voices?.includes(current)) return current;
    if (!next.allowCustomVoice) return fallback;
    const isOtherPreset = builtinPresetVoices.has(current) || allModels.some((model) => model.voices?.includes(current));
    return isOtherPreset ? fallback : current;
}

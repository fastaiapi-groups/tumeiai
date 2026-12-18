import { describe, expect, test } from "bun:test";

import {
    buildMusicRequest,
    collectAudioStudioModels,
    emptyMusicForm,
    formatCredits,
    lyricsBody,
    musicModelForTask,
    musicSourceId,
    parseAudioStudioResult,
    parseLyrics,
    voiceOptions,
    audioStudioTaskKind,
} from "../src/pages/audio-studio/audio-studio-models";
import { defaultAudioCapabilityConfig } from "../src/lib/model-capabilities";
import { fastaiSpeechVoiceForModel } from "../src/lib/fastai-speech-voice";
import type { AiConfig } from "../src/stores/use-config-store";

const speechAudio = { ...defaultAudioCapabilityConfig("openai-audio"), voices: ["zh_female_vv_uranus_bigtts", "alloy"], voiceNames: { zh_female_vv_uranus_bigtts: "Vivi 2.0" } };
const music = (tasks: string[]) => ({ ...defaultAudioCapabilityConfig(), formats: [], voices: [], music: { family: "suno-v6", familyName: "Flow Music", tasks, seconds: { min: 10, max: 360 }, outputsPerTask: 2 } });

const channels = [
    {
        id: "CHANNEL_000016",
        name: "音频",
        baseUrl: "/api/ai/system/CHANNEL_000016",
        apiKey: "",
        apiFormat: "openai",
        scope: "system",
        models: ["doubao-tts-2.0", "suno-v6", "suno-v6-lyrics", "whisper-1", "hidden-tts"],
        modelCosts: [
            { model: "doubao-tts-2.0", displayName: "Doubao TTS 2.0", capability: "audio", protocol: "openai-audio", billingMode: "fixed_request", unitPriceMicrocredits: 120000, capabilityConfig: { version: 1, audio: speechAudio } },
            { model: "suno-v6", displayName: "Suno V6", capability: "audio", protocol: "newapi-audio-music", billingMode: "fixed_request", unitPriceMicrocredits: 860000, capabilityConfig: { version: 1, audio: music(["generate", "extend", "cover"]) } },
            { model: "suno-v6-lyrics", displayName: "Suno V6 写词", capability: "audio", protocol: "newapi-audio-music", billingMode: "fixed_request", unitPriceMicrocredits: 30000, capabilityConfig: { version: 1, audio: music(["lyrics"]) } },
            { model: "whisper-1", capability: "text", billingMode: "token", unitPriceMicrocredits: 0 },
            { model: "hidden-tts", capability: "audio", billingMode: "fixed_request", unitPriceMicrocredits: 1, available: false },
        ],
    },
] as unknown as AiConfig["channels"];

describe("音频工作室模型目录", () => {
    test("按能力拆出语音模型与音乐家族，功能按固定顺序只列声明过的", () => {
        const { speech, music: families } = collectAudioStudioModels({ channels });
        expect(speech.map((item) => item.model)).toEqual(["doubao-tts-2.0"]);
        expect(families).toHaveLength(1);
        expect(families[0].name).toBe("Flow Music");
        expect(families[0].tasks).toEqual(["generate", "lyrics", "extend", "cover"]);
        expect(musicModelForTask(families[0], "lyrics")?.model).toBe("suno-v6-lyrics");
        expect(musicModelForTask(families[0], "generate")?.unitPriceMicrocredits).toBe(860000);
        expect(musicModelForTask(families[0], "stems")).toBeUndefined();
    });

    test("音色显示名优先用上游名字", () => {
        expect(voiceOptions(speechAudio)).toEqual([
            { value: "zh_female_vv_uranus_bigtts", label: "Vivi 2.0" },
            { value: "alloy", label: expect.any(String) },
        ]);
    });

    test("积分格式", () => {
        expect(formatCredits(120000)).toBe("0.12");
        expect(formatCredits(860000)).toBe("0.86");
        expect(formatCredits(1_560_000)).toBe("1.56");
        expect(formatCredits(30000)).toBe("0.03");
    });
});

describe("音乐请求字段", () => {
    test("写歌词只带主题和高级设置", () => {
        const request = buildMusicRequest("lyrics", { ...emptyMusicForm, lyricsTopic: "重新出发", lyricsMood: "热血", lyricsLanguage: "中文" });
        expect("options" in request && request.options).toEqual({ task: "lyrics", prompt: "重新出发\n情绪：热血\n语言：中文" });
    });

    test("生成音乐：BPM 写进 style，时长只在有歌词或纯音乐时发送", () => {
        const withoutLyrics = buildMusicRequest("generate", { ...emptyMusicForm, bpm: "108", seconds: "60" });
        expect("options" in withoutLyrics && withoutLyrics.options.style).toBe("108 BPM");
        expect("options" in withoutLyrics && "seconds" in withoutLyrics.options).toBe(false);
        const withLyrics = buildMusicRequest("generate", { ...emptyMusicForm, lyrics: "[Verse]\n路灯", seconds: "60", vocalGender: "female" });
        expect("options" in withLyrics && withLyrics.options).toMatchObject({ task: "generate", lyrics: "[Verse]\n路灯", seconds: 60, vocal_gender: "female" });
        const instrumental = buildMusicRequest("generate", { ...emptyMusicForm, instrumental: true, lyrics: "不该发送", vocalGender: "male", seconds: "30" });
        expect("options" in instrumental && instrumental.options).toMatchObject({ instrumental: true, lyrics: "", vocal_gender: "", seconds: 30 });
    });

    test("续写、翻唱、分离必须有源音乐", () => {
        expect(buildMusicRequest("stems", emptyMusicForm)).toEqual({ error: expect.any(String) });
        const extend = buildMusicRequest("extend", { ...emptyMusicForm, sourceId: "task_1:1", continueAt: "30" });
        expect("options" in extend && extend.options).toMatchObject({ task: "extend", source_id: "task_1:1", continue_at: 30 });
        expect(musicSourceId("task_1", 1)).toBe("task_1:1");
        expect(musicSourceId("", 0)).toBe("");
    });
});

describe("歌词与结果解析", () => {
    test("标题与分段", () => {
        const parsed = parseLyrics("[Title] 等天亮\n\n[Verse 1]\n路灯把影子拉长\n夜风穿过安静的街巷\n\n[Chorus]\n等天亮，等一束光");
        expect(parsed.title).toBe("等天亮");
        expect(parsed.sections.map((section) => section.label)).toEqual(["Verse 1", "Chorus"]);
        expect(lyricsBody(parsed)).toBe("[Verse 1]\n路灯把影子拉长\n夜风穿过安静的街巷\n\n[Chorus]\n等天亮，等一束光");
        expect(parseLyrics("标题：远方\n第一句").title).toBe("远方");
        expect(parseLyrics("[Verse]\n只有正文").title).toBe("");
    });

    test("多首音频与歌词文字", () => {
        const result = parseAudioStudioResult(JSON.stringify({ mode: "audio", audio: { url: "/a" }, audios: [{ url: "/a", storageKey: "resource:a" }, { url: "/b" }], text: "歌词" }));
        expect(result.outputs.map((item) => [item.url, item.index])).toEqual([
            ["/a", 0],
            ["/b", 1],
        ]);
        expect(result.text).toBe("歌词");
        expect(parseAudioStudioResult(JSON.stringify({ mode: "audio", text: "只有歌词" }))).toEqual({ outputs: [], text: "只有歌词" });
        expect(parseAudioStudioResult("not json")).toEqual({ outputs: [], text: "" });
        expect(audioStudioTaskKind("audio-studio:lyrics")).toBe("lyrics");
        expect(audioStudioTaskKind("workbench")).toBeNull();
    });
});

describe("音色回落", () => {
    test("声明了音色表的型号收到全局默认 alloy 时回落到型号默认音色", async () => {
        const { normalizeAudioVoiceForConfig } = await import("../src/lib/audio-generation");
        const config = { channels, model: "CHANNEL_000016::doubao-tts-2.0", audioModel: "" } as unknown as AiConfig;
        const doubao = { ...speechAudio, voices: ["zh_female_vv_uranus_bigtts", "zh_male_m191_uranus_bigtts"], defaultVoice: "zh_female_vv_uranus_bigtts", allowCustomVoice: true };
        (channels[0].modelCosts![0].capabilityConfig as { audio: unknown }).audio = doubao;
        expect(normalizeAudioVoiceForConfig(config, "alloy")).toBe("zh_female_vv_uranus_bigtts");
        expect(normalizeAudioVoiceForConfig(config, "")).toBe("zh_female_vv_uranus_bigtts");
        expect(normalizeAudioVoiceForConfig(config, "zh_male_m191_uranus_bigtts")).toBe("zh_male_m191_uranus_bigtts");
        expect(normalizeAudioVoiceForConfig(config, "my_cloned_voice")).toBe("my_cloned_voice");
    });
});

describe("fastaiSpeechVoiceForModel", () => {
    const doubao = { voices: ["zh_female_vv_uranus_bigtts"], defaultVoice: "zh_female_vv_uranus_bigtts", allowCustomVoice: true };
    const minimax = { voices: ["male-qn-qingse", "female-shaonv"], defaultVoice: "male-qn-qingse", allowCustomVoice: true };
    const fixed = { voices: ["alloy", "nova"], defaultVoice: "alloy", allowCustomVoice: false };
    const all = [doubao, minimax, fixed];

    test("does not carry another model's preset voice into a custom-voice model", () => {
        // 生产 2026-12-18：豆包音色切到 speech-2.8 后上游报 voice_not_found
        expect(fastaiSpeechVoiceForModel("zh_female_vv_uranus_bigtts", minimax, all)).toBe("male-qn-qingse");
        expect(fastaiSpeechVoiceForModel("alloy", minimax, all)).toBe("male-qn-qingse");
    });

    test("keeps voices the next model declares and user-typed custom voice ids", () => {
        expect(fastaiSpeechVoiceForModel("female-shaonv", minimax, all)).toBe("female-shaonv");
        expect(fastaiSpeechVoiceForModel("task_myClonedVoice", minimax, all)).toBe("task_myClonedVoice");
    });

    test("falls back to the default voice for fixed catalogs and empty selections", () => {
        expect(fastaiSpeechVoiceForModel("task_myClonedVoice", fixed, all)).toBe("alloy");
        expect(fastaiSpeechVoiceForModel("", doubao, all)).toBe("zh_female_vv_uranus_bigtts");
    });
});

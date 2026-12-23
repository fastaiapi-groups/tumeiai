// fastai: 转绘工作台接口（后端 internal/handler/redraw_studio_fastai.go）：剧本历史与改写、造型、准备素材、镜头复核、成片加工。
import type { RedrawGlossaryEntry, RedrawProject, RedrawScriptClip } from "./redraw-fastai";
import { http } from "./request";

export type RedrawClipChange = { shotId: string; field: string; before: string; after: string };
export type RedrawPolish = { instruction: string; shotIds?: string[]; issues?: number[]; state: "running" | "done" | "unchanged" | "failed"; changes?: RedrawClipChange[]; error?: string; at: string };
export type RedrawNameSuggestion = { from: string; to: string; reason?: string };
export type RedrawImageVersion = { resourceId: string; prompt?: string; at: string };
export type RedrawOutfit = { id: string; name: string; description: string; shots: number[]; image?: { resourceId?: string; state: "running" | "done" | "failed"; error?: string } };
export type RedrawOutfitInput = { id: string; name: string; description: string; shots: number[] };

export type RedrawTrim = { startMs: number; endMs: number };
export type RedrawVideoVersion = { resourceId: string; attempt: number; videoSeconds: number; note?: string; trim?: RedrawTrim; mark?: string; at: string };
export type RedrawShotStudio = { versions?: RedrawVideoVersion[]; mark?: "approved" | "rework"; markNote?: string; trim?: RedrawTrim; bind?: { keys: string[] }; refImages?: Record<string, string> };

export type RedrawCaptionKind = "none" | "target" | "translated" | "source" | "bilingual";
export type RedrawFinishOptions = {
    captions: RedrawCaptionKind;
    burn: boolean;
    fontPercent: number;
    position: "bottom" | "middle" | "top";
    marginPercent: number;
    musicResourceId: string;
    musicVolume: number;
    voiceVolume: number;
    duck: boolean;
    splitSeconds: number;
    separateAudio: boolean;
};
export type RedrawFinishFile = { kind: "video" | "audio" | "srt"; name: string; part: number; resourceId?: string; text?: string; startMs: number; endMs: number };
export type RedrawFinish = { options: RedrawFinishOptions; files: RedrawFinishFile[]; at: string };

export type RedrawScriptVersion = { id: string; version: number; parent: number; current: boolean; reason: string; summary: string; createdBy: string; createdAt: string };
export type RedrawScriptVersionDetail = RedrawScriptVersion & { clips: RedrawScriptClip[]; changes: RedrawClipChange[] | null };
export type RedrawPreparePlan = {
    items: { kind: "design" | "outfit" | "voice"; assetId: string; type: string; name: string; detail?: string }[];
    imageCount: number;
    voiceCount: number;
    imageUnitMicrocredits: number;
    voiceUnitMicrocredits: number;
    totalMicrocredits: number;
    blockedReason?: string;
};
export type RedrawShotBatchAction = "video" | "storyboard" | "approve" | "rework" | "clear_mark";

const base = (id: string) => `/redraw/projects/${encodeURIComponent(id)}`;
const assetBase = (id: string, assetId: string) => `${base(id)}/assets/${encodeURIComponent(assetId)}`;
const shotBase = (id: string, shotId: string) => `${base(id)}/shots/${encodeURIComponent(shotId)}`;

export const renameRedrawProject = (id: string, title: string) => http.put<RedrawProject>(`${base(id)}/title`, { title });

export const listRedrawScriptVersions = (id: string, signal?: AbortSignal) => http.get<RedrawScriptVersion[]>(`${base(id)}/script/versions`, { signal });
export const getRedrawScriptVersion = (id: string, version: number, signal?: AbortSignal) => http.get<RedrawScriptVersionDetail>(`${base(id)}/script/versions/${version}`, { signal });
/** version 为 0 表示撤回上一步。 */
export const restoreRedrawScript = (id: string, version: number) => http.post<RedrawProject>(`${base(id)}/script/restore`, { version });
export const rewriteRedrawScript = (id: string) => http.post<RedrawProject>(`${base(id)}/script/rewrite`);
export const polishRedrawScript = (id: string, instruction: string, shotIds: string[]) => http.post<RedrawProject>(`${base(id)}/script/polish`, { instruction, shotIds });
export const checkRedrawScript = (id: string) => http.post<RedrawProject>(`${base(id)}/script/check`);
export const decideRedrawIssues = (id: string, issues: number[], decision: "accept" | "keep", note = "") => http.post<RedrawProject>(`${base(id)}/script/issues`, { issues, decision, note });

export const suggestRedrawNames = (id: string) => http.post<RedrawProject>(`${base(id)}/names/suggest`);
export const applyRedrawNames = (id: string, entries: RedrawGlossaryEntry[]) => http.post<RedrawProject>(`${base(id)}/names/apply`, { entries });
export const setRedrawKeepLook = (id: string, assetId: string, keep: boolean) => http.put<RedrawProject>(`${assetBase(id, assetId)}/keep-look`, { keep });
/** shotIds 为空时设为这个素材的主图；resourceId 为空且有 shotIds 时，这几个镜头恢复用主图。 */
export const pickRedrawAssetImage = (id: string, assetId: string, resourceId: string, shotIds: string[] = []) => http.post<RedrawProject>(`${assetBase(id, assetId)}/image/use`, { resourceId, shotIds });
export const planRedrawOutfits = (id: string, assetId: string) => http.post<RedrawProject>(`${assetBase(id, assetId)}/outfits/plan`);
export const saveRedrawOutfits = (id: string, assetId: string, outfits: RedrawOutfitInput[]) => http.put<RedrawProject>(`${assetBase(id, assetId)}/outfits`, { outfits });
export const generateRedrawOutfit = (id: string, assetId: string, outfitId: string) => http.post<RedrawProject>(`${assetBase(id, assetId)}/outfits/${encodeURIComponent(outfitId)}/image`);
export const getRedrawPreparePlan = (id: string, signal?: AbortSignal) => http.get<RedrawPreparePlan>(`${base(id)}/prepare`, { signal });
export const prepareRedrawAssets = (id: string, input: { outfits: boolean; voices: boolean }) => http.post<RedrawProject>(`${base(id)}/prepare`, input);

export const batchRedrawShots = (id: string, shotIds: string[], action: RedrawShotBatchAction, note = "") => http.post<RedrawProject>(`${base(id)}/shots/batch`, { shotIds, action, note });
export const reviewRedrawShot = (id: string, shotId: string, input: { mark?: string; note?: string; trim?: RedrawTrim; clearTrim?: boolean }) => http.put<RedrawProject>(`${shotBase(id, shotId)}/review`, input);
export const restoreRedrawShotVersion = (id: string, shotId: string, resourceId: string) => http.post<RedrawProject>(`${shotBase(id, shotId)}/video/use`, { resourceId });
export const bindRedrawShotAssets = (id: string, shotId: string, input: { keys: string[]; auto: boolean }) => http.put<RedrawProject>(`${shotBase(id, shotId)}/assets`, input);

export const finishRedrawExport = (id: string, options: RedrawFinishOptions) => http.post<RedrawProject>(`${base(id)}/finish`, options);

// ---------- 画风宫格版的逐句译文 ----------

export type RedrawLocalLine = { id: string; no: string; shot: number; start: number; end: number; speaker: string; source: string; text: string; edited: boolean; maxUnits: number; outdated?: boolean };
export type RedrawLineJob = { language: string; shorten?: boolean; state: "running" | "done" | "failed"; texts?: Record<string, string>; error?: string; at: string };
export type RedrawLocalLines = { language: string; sourceLanguage: string; lines: RedrawLocalLine[]; job?: RedrawLineJob; estimateMicrocredits: number };

export const getRedrawLocalLines = (id: string, language: string, signal?: AbortSignal) => http.get<RedrawLocalLines>(`${base(id)}/local-lines`, { params: { language }, signal });
export const saveRedrawLocalLines = (id: string, language: string, texts: Record<string, string>) => http.put<RedrawProject>(`${base(id)}/local-lines`, { language, texts });
export const translateRedrawLocalLines = (id: string, input: { language: string; ids: string[]; shorten: boolean; current: Record<string, string> }) => http.post<RedrawProject>(`${base(id)}/local-lines/translate`, input);

// ---------- 纠错重做 ----------

export type RedrawCorrectionPlan = { problems: string[]; items: { label: string; microcredits: number; optional?: boolean }[]; totalMicrocredits: number; maxMicrocredits: number };

export const getRedrawCorrectionPlan = (id: string, shotId: string, signal?: AbortSignal) => http.get<RedrawCorrectionPlan>(`${shotBase(id, shotId)}/correct`, { signal });
export const correctRedrawShot = (id: string, shotId: string, input: { problems: string[]; note: string }) => http.post<RedrawProject>(`${shotBase(id, shotId)}/correct`, input);

// fastai: 导出成片：干净成片、字幕下载、剪映草稿，以及成片加工（烧字幕、背景音乐、分集、单独声音轨）。
import { useQuery } from "@tanstack/react-query";
import { App, Button, Checkbox, Dropdown, InputNumber, Radio, Select, Tag } from "antd";
import { useRef, useState } from "react";

import { FastaiRedrawJianyingModal } from "@/pages/manju-batch/fastai-redraw-jianying-modal";
import { exportSkippedRedrawProject, getRedrawSRT, getRedrawVoiceCheck } from "@/services/api/redraw-fastai";
import { finishRedrawExport, type RedrawCaptionKind, type RedrawFinishOptions } from "@/services/api/redraw-studio-fastai";
import { resourceFileUrl, uploadResourceFile } from "@/services/api/resources";

import { downloadText, formatRedrawDuration, redrawErrorText, redrawShotNumbers, type RedrawPanelProps } from "./fastai-redraw-shared";

const DEFAULTS: RedrawFinishOptions = { captions: "target", burn: true, fontPercent: 5, position: "bottom", marginPercent: 8, musicResourceId: "", musicVolume: 30, voiceVolume: 100, duck: true, splitSeconds: 0, separateAudio: false };
const CAPTIONS: { value: RedrawCaptionKind; label: string }[] = [
    { value: "none", label: "不要字幕" },
    { value: "target", label: "成片台词" },
    { value: "translated", label: "译文" },
    { value: "source", label: "原片原文" },
    { value: "bilingual", label: "双语（成片台词 + 原文）" },
];

export function RedrawFinalPanel({ project, busy, act }: RedrawPanelProps) {
    const { message } = App.useApp();
    const [draftOpen, setDraftOpen] = useState(false);
    const exported = project.creative?.export;
    const subs = project.creative?.subtitles;
    const exportStep = project.steps.find((step) => step.name === "export" || step.name === "precise_export");
    const waiting = project.settings.approvedOnly ? project.shots.filter((shot) => shot.studio?.mark !== "approved") : [];
    if (!project.finalResourceId) {
        return (
            <div className="fastai-redraw-panel">
                {project.settings.skipExport ? (
                    <div className="fastai-redraw-row">
                        <span className="fastai-redraw-muted">批量转绘时没有勾选导出，所以没有拼成片。</span>
                        <Button type="primary" disabled={busy || project.status !== "succeeded"} onClick={() => void act(() => exportSkippedRedrawProject(project.id), "已开始导出成片")}>
                            导出成片
                        </Button>
                    </div>
                ) : (
                    <p className="fastai-redraw-muted">所有镜头完成后自动拼接成片。</p>
                )}
                {waiting.length ? <p>开了「全部通过才导出」，还有镜头 {redrawShotNumbers(waiting.map((shot) => shot.idx))} 没标记通过。</p> : null}
                {exportStep?.error ? <p className="fastai-redraw-error">{exportStep.error}</p> : null}
            </div>
        );
    }
    const download = async (kind: "final" | "translated" | "source_final" | "bilingual") => {
        try {
            const srt = await getRedrawSRT(project.id, kind);
            if (!srt.text) return void message.info("这部片子没有这种字幕");
            downloadText(srt.name, srt.text);
        } catch (error) {
            message.error(redrawErrorText(error));
        }
    };
    return (
        <div className="fastai-redraw-export">
            <div className="fastai-redraw-form">
                <video className="fastai-redraw-final" src={resourceFileUrl(project.finalResourceId)} controls preload="metadata" />
                {exported ? (
                    <p className="fastai-redraw-muted">
                        成片 {formatRedrawDuration(exported.durationMs)}，原片 {formatRedrawDuration(exported.sourceDurationMs)}，{exported.width}×{exported.height}
                    </p>
                ) : null}
                <div className="fastai-redraw-row">
                    <Button type="primary" href={resourceFileUrl(project.finalResourceId)} download>
                        下载成片
                    </Button>
                    <Dropdown
                        menu={{
                            items: [
                                { key: "final", label: "成片台词字幕", disabled: !subs },
                                { key: "translated", label: "译文字幕", disabled: !subs?.translated },
                                { key: "source_final", label: "原文字幕（按成片时间）" },
                                { key: "bilingual", label: "双语字幕", disabled: !subs },
                            ],
                            onClick: ({ key }) => void download(key as "final"),
                        }}
                    >
                        <Button>下载字幕</Button>
                    </Dropdown>
                    <Button onClick={() => setDraftOpen(true)}>导出至剪映</Button>
                </div>
                <VoiceCheckCard projectId={project.id} version={project.finalResourceId} />
            </div>
            <FinishForm project={project} busy={busy} act={act} />
            {draftOpen ? <FastaiRedrawJianyingModal projectId={project.id} title={project.title} precise={project.mode === "precise"} onClose={() => setDraftOpen(false)} /> : null}
        </div>
    );
}

function FinishForm({ project, busy, act }: RedrawPanelProps) {
    const { message } = App.useApp();
    const saved = project.creative?.finish;
    const [options, setOptions] = useState<RedrawFinishOptions>(() => saved?.options ?? DEFAULTS);
    const [musicName, setMusicName] = useState("");
    const [uploading, setUploading] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);
    const step = project.actions?.find((item) => item.name === "finish_export");
    const working = step?.status === "running" || step?.status === "pending";
    const set = (patch: Partial<RedrawFinishOptions>) => setOptions((prev) => ({ ...prev, ...patch }));
    const captioned = options.captions !== "none";
    const files = saved?.files ?? [];
    const upload = async (file: File) => {
        setUploading(true);
        try {
            const resource = await uploadResourceFile(file, "audio", { fileName: file.name });
            set({ musicResourceId: resource.id });
            setMusicName(file.name);
        } catch (error) {
            message.error(redrawErrorText(error, "上传失败"));
        } finally {
            setUploading(false);
        }
    };
    return (
        <section className="fastai-redraw-boxed fastai-redraw-form" aria-label="成片加工">
            <h3 className="fastai-redraw-subtitle">成片加工</h3>
            <p className="fastai-redraw-muted">另外生成一份，上面的干净成片不变，不额外扣费。</p>
            <label>
                <span>字幕</span>
                <Select value={options.captions} options={CAPTIONS} onChange={(captions) => set({ captions, burn: captions === "none" ? false : options.burn })} />
            </label>
            {captioned ? (
                <>
                    <Checkbox checked={options.burn} onChange={(event) => set({ burn: event.target.checked })}>
                        把字幕烧进画面（不勾只给字幕文件）
                    </Checkbox>
                    {options.burn ? (
                        <div className="fastai-redraw-grid">
                            <label>
                                <span>字号（画面高度的百分比）</span>
                                <InputNumber min={2} max={12} step={0.5} value={options.fontPercent} onChange={(value) => set({ fontPercent: value ?? 5 })} />
                            </label>
                            <label>
                                <span>位置</span>
                                <Select
                                    value={options.position}
                                    onChange={(position) => set({ position })}
                                    options={[
                                        { value: "bottom", label: "底部" },
                                        { value: "middle", label: "中间" },
                                        { value: "top", label: "顶部" },
                                    ]}
                                />
                            </label>
                            <label>
                                <span>离画面边缘（百分比）</span>
                                <InputNumber min={0} max={45} value={options.marginPercent} disabled={options.position === "middle"} onChange={(value) => set({ marginPercent: value ?? 0 })} />
                            </label>
                        </div>
                    ) : null}
                </>
            ) : null}
            <input
                ref={fileRef}
                type="file"
                accept="audio/*"
                hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void upload(file);
                }}
            />
            <div className="fastai-redraw-row">
                <span>背景音乐</span>
                <Button size="small" loading={uploading} onClick={() => fileRef.current?.click()}>
                    {options.musicResourceId ? "换一首" : "上传音乐"}
                </Button>
                {options.musicResourceId ? (
                    <>
                        <span className="fastai-redraw-muted">{musicName || "已选音乐"}</span>
                        <Button size="small" type="link" danger onClick={() => set({ musicResourceId: "" })}>
                            不要音乐
                        </Button>
                    </>
                ) : null}
            </div>
            <div className="fastai-redraw-grid">
                <label>
                    <span>原声音量（%，0 为静音）</span>
                    <InputNumber min={0} max={200} value={options.voiceVolume} onChange={(value) => set({ voiceVolume: value ?? 100 })} />
                </label>
                <label>
                    <span>音乐音量（%）</span>
                    <InputNumber min={0} max={200} disabled={!options.musicResourceId} value={options.musicVolume} onChange={(value) => set({ musicVolume: value ?? 0 })} />
                </label>
            </div>
            <Checkbox checked={options.duck} disabled={!options.musicResourceId} onChange={(event) => set({ duck: event.target.checked })}>
                有人说话时自动压低音乐
            </Checkbox>
            <Checkbox checked={options.separateAudio} onChange={(event) => set({ separateAudio: event.target.checked })}>
                另外给一份单独的声音文件
            </Checkbox>
            <Radio.Group
                value={options.splitSeconds > 0}
                onChange={(event) => set({ splitSeconds: event.target.value ? 60 : 0 })}
                options={[
                    { value: false, label: "整合成一部" },
                    { value: true, label: "按时长自动分集" },
                ]}
            />
            {options.splitSeconds > 0 ? (
                <label>
                    <span>每集大约多少秒（只在镜头之间切开）</span>
                    <InputNumber min={10} max={3600} value={options.splitSeconds} onChange={(value) => set({ splitSeconds: value ?? 60 })} />
                </label>
            ) : null}
            <div className="fastai-redraw-row">
                <Button type="primary" disabled={busy || uploading || working} onClick={() => void act(() => finishRedrawExport(project.id, options), "已开始加工")}>
                    生成加工版
                </Button>
                {working ? <Tag color="processing">加工中</Tag> : null}
                {step?.detail ? <span className="fastai-redraw-muted">{step.detail}</span> : null}
            </div>
            {step?.error ? <p className="fastai-redraw-error">{step.error}</p> : null}
            {files.length ? (
                <ul className="fastai-redraw-list">
                    {files.map((file, index) => (
                        <li key={index}>
                            <span>
                                {file.name} <span className="fastai-redraw-muted">{formatRedrawDuration(file.endMs - file.startMs)}</span>
                            </span>
                            {file.kind === "srt" ? (
                                <Button size="small" onClick={() => downloadText(file.name, file.text ?? "")}>
                                    下载
                                </Button>
                            ) : (
                                <Button size="small" href={resourceFileUrl(file.resourceId ?? "")} download={file.name}>
                                    下载
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            ) : null}
        </section>
    );
}

/** 整集声音检查：按角色汇总逐镜头台词复核，标出要人看的角色和镜头。 */
function VoiceCheckCard({ projectId, version }: { projectId: string; version: string }) {
    const check = useQuery({ queryKey: ["redraw-voice-check", projectId, version], queryFn: ({ signal }) => getRedrawVoiceCheck(projectId, signal) });
    const data = check.data;
    if (check.isError) return <p className="fastai-redraw-muted">{redrawErrorText(check.error)}</p>;
    if (!data) return null;
    return (
        <section className="fastai-redraw-voice-check">
            <h3>整集声音检查</h3>
            <p className="fastai-redraw-muted">
                复核了 {data.checkedShots}/{data.shots} 个镜头
                {data.failedShots.length ? `，没过：镜头 ${redrawShotNumbers(data.failedShots)}` : ""}
                {data.silentShots?.length ? `，没有声音：镜头 ${redrawShotNumbers(data.silentShots)}` : ""}
                {data.overrunShots?.length ? `，台词超时：镜头 ${redrawShotNumbers(data.overrunShots)}` : ""}。{data.voiceprintNote}。
            </p>
            <ul>
                {data.characters.map((c) => (
                    <li key={c.id} data-bad={c.flagged ? "true" : undefined}>
                        <strong>{c.name.replace(/^voice:/, "")}</strong>
                        <span className="fastai-redraw-muted">
                            {" "}
                            {c.lines} 句 · 镜头 {redrawShotNumbers(c.shots)}
                            {c.wrongSpeaker?.length ? ` · 说错人 ${c.wrongSpeaker.join("、")}` : ""}
                            {c.missing?.length ? ` · 漏说 ${c.missing.join("、")}` : ""}
                            {c.typos?.length ? ` · 错字 ${c.typos.join("、")}` : ""}
                            {c.reasons?.length ? ` · ${c.reasons.join("；")}` : ""}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

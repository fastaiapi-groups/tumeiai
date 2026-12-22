// fastai: 分镜与成片页的共用部件：勾选批量操作、出片开关、原片/参考图/成片并排、通过与返修、裁切、多版本对比、绑定资产。
import { App, Button, Checkbox, Input, InputNumber, Select, Tag } from "antd";
import { useRef, useState, type ReactNode } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { updateRedrawSettings, type RedrawProject, type RedrawSettings, type RedrawShot, type RedrawStoryboard } from "@/services/api/redraw-fastai";
import { batchRedrawShots, bindRedrawShotAssets, restoreRedrawShotVersion, reviewRedrawShot, type RedrawShotBatchAction, type RedrawTrim } from "@/services/api/redraw-studio-fastai";
import { resourceFileUrl } from "@/services/api/resources";

import { formatRedrawTime, type RedrawPanelProps } from "./fastai-redraw-shared";

type Batch = { action: RedrawShotBatchAction; title: string; ok: string; done: string; hint: string; note: boolean };
const BATCHES: Batch[] = [
    { action: "video", title: "生成视频", ok: "开始生成", done: "已开始生成", hint: "勾选的镜头会重新出视频并重新扣费，现在的视频留在版本里；没勾选的镜头不动。", note: true },
    { action: "storyboard", title: "重写分镜脚本", ok: "开始重写", done: "已开始重写", hint: "只重写分镜脚本，写完停下来等你看，不会自动出视频。", note: false },
    { action: "approve", title: "标记通过", ok: "标记通过", done: "已标记通过", hint: "", note: false },
    { action: "rework", title: "标记返修", ok: "标记返修", done: "已标记返修", hint: "只做标记，不会重做视频。", note: true },
    { action: "clear_mark", title: "清除标记", ok: "清除", done: "已清除标记", hint: "", note: false },
];

/** 顶部工具栏：全选、批量操作、出片开关、批量生成视频。 */
export function ShotToolbar({ project, busy, act, shots, selected, onSelect, children }: RedrawPanelProps & { shots: RedrawShot[]; selected: string[]; onSelect: (ids: string[]) => void; children?: ReactNode }) {
    const { modal } = App.useApp();
    const localized = project.mode === "localized";
    const run = (batch: Batch) => {
        let note = "";
        const start = async () => {
            if (await act(() => batchRedrawShots(project.id, selected, batch.action, note), batch.done)) onSelect([]);
        };
        if (!batch.hint) return void start();
        modal.confirm({
            title: `${batch.title}：${selected.length} 个镜头`,
            content: (
                <div className="fastai-redraw-form">
                    <span>{batch.hint}</span>
                    {batch.note ? <Input.TextArea rows={2} maxLength={300} placeholder="可不填：哪里要注意" onChange={(event) => (note = event.target.value)} /> : null}
                </div>
            ),
            okText: batch.ok,
            cancelText: "取消",
            onOk: start,
        });
    };
    const toggle = (key: "tailContinuity" | "autoErase" | "approvedOnly", label: string, title: string) => (
        <Checkbox checked={!!project.settings[key]} disabled={busy} title={title} onChange={(event) => void act(() => updateRedrawSettings(project.id, { ...project.settings, [key]: event.target.checked } as RedrawSettings), "已保存")}>
            {label}
        </Checkbox>
    );
    return (
        <div className="fastai-redraw-toolbar">
            <Checkbox checked={!!shots.length && selected.length === shots.length} indeterminate={!!selected.length && selected.length < shots.length} onChange={(event) => onSelect(event.target.checked ? shots.map((shot) => shot.id) : [])}>
                全选（已选 {selected.length}）
            </Checkbox>
            <Select
                className="fastai-redraw-batch"
                aria-label="批量操作"
                placeholder="批量操作"
                value={null}
                disabled={busy || !selected.length}
                onChange={(action: string | null) => {
                    const batch = BATCHES.find((item) => item.action === action);
                    if (batch) run(batch);
                }}
                options={BATCHES.filter((item) => localized || item.action !== "storyboard").map((item) => ({ value: item.action, label: item.title }))}
            />
            {children}
            <span className="fastai-redraw-spacer" />
            {localized ? toggle("tailContinuity", "尾帧连续", "同一场景里，后一个镜头从前一个镜头的最后一帧接着拍；会一个接一个出，更慢") : null}
            {toggle("autoErase", "生成后自动去字幕", "全部镜头出完后，检查画面里有没有字幕，有就抹掉")}
            {toggle("approvedOnly", "全部通过才导出", "每个镜头都标记通过后才拼成片")}
            <Button type="primary" disabled={busy || !selected.length} onClick={() => run(BATCHES[0])}>
                批量生成视频
            </Button>
        </div>
    );
}

type RefImage = { resourceId: string; name: string; label: string };

/** 原片 → 参考图 → 成片，三样并排。 */
export function ShotCompare({ shot, refs, poster }: { shot: RedrawShot; refs: RefImage[]; poster?: string }) {
    return (
        <div className="fastai-redraw-compare">
            <figure>
                {shot.clipResourceId ? <video src={resourceFileUrl(shot.clipResourceId)} controls preload="metadata" /> : <div className="fastai-redraw-placeholder">还没有片段</div>}
                <figcaption>
                    原片 {formatRedrawTime(shot.sourceStartMs / 1000)} – {formatRedrawTime(shot.sourceEndMs / 1000)}
                </figcaption>
            </figure>
            <figure>
                {refs.length ? (
                    <div className="fastai-redraw-refs">
                        {refs.map((ref, index) => (
                            <a key={index} href={resourceFileUrl(ref.resourceId)} target="_blank" rel="noreferrer" title={`${ref.label} ${ref.name}`}>
                                <img src={resourceFileUrl(ref.resourceId)} alt={`${ref.label} ${ref.name}`} loading="lazy" />
                                <span>{ref.name}</span>
                            </a>
                        ))}
                    </div>
                ) : (
                    <div className="fastai-redraw-placeholder">还没有参考图</div>
                )}
                <figcaption>参考图 {refs.length} 张</figcaption>
            </figure>
            <figure>
                {shot.videoResourceId ? (
                    <video key={shot.videoResourceId} src={resourceFileUrl(shot.videoResourceId)} controls preload="metadata" />
                ) : poster ? (
                    <img src={resourceFileUrl(poster)} alt={`镜头 ${shot.idx + 1} 首帧`} loading="lazy" />
                ) : (
                    <div className="fastai-redraw-placeholder">还没有视频</div>
                )}
                <figcaption>
                    成片{shot.videoSeconds ? ` ${shot.videoSeconds} 秒` : ""}
                    {shot.studio?.trim ? ` · 用 ${formatRedrawTime(shot.studio.trim.startMs / 1000)} – ${formatRedrawTime(shot.studio.trim.endMs / 1000)}` : ""}
                </figcaption>
            </figure>
        </div>
    );
}

export function StoryboardView({ project, storyboard }: { project: RedrawProject; storyboard: RedrawStoryboard }) {
    // 分镜里用 c1、c2 指角色，给人看时换成名字。
    const names = new Map(project.creative?.cast?.characters.map((item) => [item.id, item.name]));
    const named = (text?: string) => (text ?? "").replace(/c\d+/g, (id) => names.get(id) ?? id);
    return (
        <div className="fastai-redraw-board">
            {storyboard.setting ? <p className="fastai-redraw-muted">环境：{named(storyboard.setting)}</p> : null}
            <ol>
                {storyboard.beats?.map((beat, index) => (
                    <li key={index}>
                        <strong>
                            {beat.start.toFixed(1)}–{beat.end.toFixed(1)} 秒 {named(beat.title)}
                        </strong>
                        <p>{named(beat.action)}</p>
                        <p className="fastai-redraw-muted">{[beat.camera && `镜头：${named(beat.camera)}`, beat.emotion && `情绪：${named(beat.emotion)}`, beat.sound && `声音：${named(beat.sound)}`].filter(Boolean).join("；")}</p>
                    </li>
                ))}
            </ol>
        </div>
    );
}

/** 版本与复核：通过、返修、裁切、版本对比、绑定资产。 */
export function ShotReviewBar({ project, busy, act, shot }: RedrawPanelProps & { shot: RedrawShot }) {
    const [dialog, setDialog] = useState<"" | "rework" | "trim" | "versions" | "bind">("");
    const studio = shot.studio;
    const versions = studio?.versions ?? [];
    const close = () => setDialog("");
    const mark = (value: string, note = "") => act(() => reviewRedrawShot(project.id, shot.id, { mark: value, note }), value === "approved" ? "已通过" : value === "rework" ? "已标记返修" : "已清除标记");
    return (
        <div className="fastai-redraw-row">
            {studio?.mark === "approved" ? <Tag color="success">已通过</Tag> : null}
            {studio?.mark === "rework" ? <Tag color="warning">返修{studio.markNote ? `：${studio.markNote}` : ""}</Tag> : null}
            <Button size="small" aria-pressed={studio?.mark === "approved"} disabled={busy || !shot.videoResourceId} onClick={() => void mark(studio?.mark === "approved" ? "" : "approved")}>
                {studio?.mark === "approved" ? "取消通过" : "通过"}
            </Button>
            <Button size="small" aria-pressed={studio?.mark === "rework"} disabled={busy || !shot.videoResourceId} onClick={() => (studio?.mark === "rework" ? void mark("") : setDialog("rework"))}>
                {studio?.mark === "rework" ? "取消返修" : "返修"}
            </Button>
            <Button size="small" disabled={busy || !shot.videoResourceId} onClick={() => setDialog("trim")}>
                裁切
            </Button>
            <Button size="small" disabled={!versions.length} onClick={() => setDialog("versions")}>
                版本对比（{versions.length + (shot.videoResourceId ? 1 : 0)}）
            </Button>
            {project.mode === "localized" ? (
                <Button size="small" disabled={busy} onClick={() => setDialog("bind")}>
                    绑定资产{studio?.bind ? "（手动）" : ""}
                </Button>
            ) : null}
            {dialog === "rework" ? <ReworkModal shot={shot} busy={busy} onClose={close} onSave={(note) => mark("rework", note)} /> : null}
            {dialog === "trim" ? <TrimModal project={project} busy={busy} act={act} shot={shot} onClose={close} /> : null}
            {dialog === "versions" ? <VersionsModal project={project} busy={busy} act={act} shot={shot} onClose={close} /> : null}
            {dialog === "bind" ? <BindModal project={project} busy={busy} act={act} shot={shot} onClose={close} /> : null}
        </div>
    );
}

function ReworkModal({ shot, busy, onClose, onSave }: { shot: RedrawShot; busy: boolean; onClose: () => void; onSave: (note: string) => Promise<boolean> }) {
    const [note, setNote] = useState(shot.studio?.markNote ?? "");
    return (
        <AppModal open title={`镜头 ${shot.idx + 1} 要返修`} okText="标记返修" cancelText="取消" okButtonProps={{ disabled: busy }} onCancel={onClose} onOk={async () => (await onSave(note)) && onClose()}>
            <Input.TextArea aria-label="返修说明" rows={3} maxLength={300} placeholder="哪里要改（可不填）" value={note} onChange={(event) => setNote(event.target.value)} />
        </AppModal>
    );
}

function TrimModal({ project, busy, act, shot, onClose }: RedrawPanelProps & { shot: RedrawShot; onClose: () => void }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [length, setLength] = useState(shot.videoSeconds || 0);
    const [trim, setTrim] = useState({ start: (shot.studio?.trim?.startMs ?? 0) / 1000, end: (shot.studio?.trim?.endMs ?? 0) / 1000 });
    const end = trim.end || length;
    const save = (input: { trim?: RedrawTrim; clearTrim?: boolean }) => act(() => reviewRedrawShot(project.id, shot.id, input), "已保存，成片需要重新导出");
    const here = () => Math.round((videoRef.current?.currentTime ?? 0) * 100) / 100;
    return (
        <AppModal
            open
            title={`裁切镜头 ${shot.idx + 1}`}
            okText="保存裁切"
            cancelText="取消"
            okButtonProps={{ disabled: busy || end - trim.start < 0.5 }}
            onCancel={onClose}
            onOk={async () => (await save({ trim: { startMs: Math.round(trim.start * 1000), endMs: Math.round(end * 1000) } })) && onClose()}
        >
            <div className="fastai-redraw-form">
                <video ref={videoRef} className="fastai-redraw-trim" src={resourceFileUrl(shot.videoResourceId)} controls preload="metadata" onLoadedMetadata={(event) => setLength(Math.floor(event.currentTarget.duration * 100) / 100)} />
                <div className="fastai-redraw-row">
                    <span>从</span>
                    <InputNumber aria-label="开始（秒）" min={0} max={Math.max(0, end - 0.5)} step={0.1} value={trim.start} onChange={(value) => setTrim({ ...trim, start: value ?? 0 })} />
                    <Button size="small" onClick={() => setTrim({ ...trim, start: here() })}>
                        用当前画面
                    </Button>
                    <span>到</span>
                    <InputNumber aria-label="结束（秒）" min={0.5} max={length || undefined} step={0.1} value={end} onChange={(value) => setTrim({ ...trim, end: value ?? length })} />
                    <Button size="small" onClick={() => setTrim({ ...trim, end: here() })}>
                        用当前画面
                    </Button>
                    <span>秒</span>
                </div>
                <p className="fastai-redraw-muted">保留 {Math.max(0, end - trim.start).toFixed(1)} 秒。原视频不动，只影响成片和剪映草稿。</p>
                {shot.studio?.trim ? (
                    <Button disabled={busy} onClick={async () => (await save({ clearTrim: true })) && onClose()}>
                        取消裁切，用整段
                    </Button>
                ) : null}
            </div>
        </AppModal>
    );
}

function VersionsModal({ project, busy, act, shot, onClose }: RedrawPanelProps & { shot: RedrawShot; onClose: () => void }) {
    const versions = [...(shot.studio?.versions ?? [])].filter((item) => item.resourceId !== shot.videoResourceId).reverse();
    return (
        <AppModal open title={`镜头 ${shot.idx + 1} 的视频版本`} width={960} footer={null} onCancel={onClose}>
            <div className="fastai-redraw-versions">
                {shot.videoResourceId ? (
                    <figure>
                        <video src={resourceFileUrl(shot.videoResourceId)} controls preload="metadata" />
                        <figcaption>
                            <Tag color="success">现在用的</Tag>
                            {shot.videoNote}
                        </figcaption>
                    </figure>
                ) : null}
                {versions.map((version) => (
                    <figure key={version.resourceId}>
                        <video src={resourceFileUrl(version.resourceId)} controls preload="metadata" />
                        <figcaption>
                            {new Date(version.at).toLocaleString("zh-CN")}
                            {version.note ? ` · ${version.note}` : ""}
                            <Button size="small" disabled={busy} onClick={async () => (await act(() => restoreRedrawShotVersion(project.id, shot.id, version.resourceId), "已换成这一版，成片需要重新导出")) && onClose()}>
                                用这一版
                            </Button>
                        </figcaption>
                    </figure>
                ))}
            </div>
        </AppModal>
    );
}

function BindModal({ project, busy, act, shot, onClose }: RedrawPanelProps & { shot: RedrawShot; onClose: () => void }) {
    const options = project.assets.filter((asset) => (asset.type === "character" ? asset.key.startsWith("cast.") : true)).map((asset) => ({ value: asset.key, label: `${asset.name}${asset.imageResourceId ? "" : "（还没有图）"}` }));
    const known = new Set(options.map((option) => option.value));
    const [keys, setKeys] = useState<string[]>(() => (shot.studio?.bind?.keys ?? shot.videoRefs?.map((ref) => ref.key) ?? []).filter((key, index, all) => known.has(key) && all.indexOf(key) === index));
    return (
        <AppModal
            open
            title={`镜头 ${shot.idx + 1} 带哪些参考图`}
            okText="保存"
            cancelText="取消"
            okButtonProps={{ disabled: busy }}
            onCancel={onClose}
            onOk={async () => (await act(() => bindRedrawShotAssets(project.id, shot.id, { keys, auto: false }), "已绑定，重新生成这个镜头后生效")) && onClose()}
        >
            <div className="fastai-redraw-form">
                <Select mode="multiple" aria-label="角色、场景和道具" placeholder="选角色、场景、道具" value={keys} onChange={setKeys} options={options} optionFilterProp="label" />
                <p className="fastai-redraw-muted">默认按剧本自动选。手动选了之后只带这里选的，没有图的不会带。</p>
                {shot.studio?.bind ? (
                    <Button disabled={busy} onClick={async () => (await act(() => bindRedrawShotAssets(project.id, shot.id, { keys: [], auto: true }), "已改回自动选")) && onClose()}>
                        改回自动选
                    </Button>
                ) : null}
            </div>
        </AppModal>
    );
}

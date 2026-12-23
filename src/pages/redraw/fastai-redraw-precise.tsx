// fastai: 精准转绘（§6.3，P4）的宫格页和镜头视频页。
import { App, Button, Checkbox, Input, Tag } from "antd";
import { useRef, useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { redoRedrawShotGrid, redoRedrawShotVideo, replaceRedrawGridCell, uploadRedrawShotVideo, type RedrawProject, type RedrawShot } from "@/services/api/redraw-fastai";
import { resourceFileUrl, uploadResourceFile } from "@/services/api/resources";

import { formatRedrawDuration, redrawShotRendering } from "./fastai-redraw-shared";
import { CorrectionNote, CorrectShotButton } from "./fastai-redraw-correct";
import { ShotCompare, ShotReviewBar, ShotToolbar } from "./fastai-redraw-shot-studio";
import { EraseAllSubtitlesButton, EraseSubtitleButtons } from "./fastai-redraw-erase";

type ActFn = (fn: () => Promise<RedrawProject | unknown>, done?: string) => Promise<boolean>;
type PanelProps = { project: RedrawProject; busy: boolean; act: ActFn };

const VIDEO_STATE: Record<string, { label: string; color?: string }> = {
    "": { label: "等待出片" },
    checking: { label: "复核中", color: "processing" },
    done: { label: "已出片", color: "success" },
    failed: { label: "出片失败", color: "error" },
};

/** 宫格页：原宫格、新宫格、首帧并排；可改提示词重做、上传图片替换一格。 */
export function PreciseGridPanel({ project, busy, act }: PanelProps) {
    const { message } = App.useApp();
    const [edit, setEdit] = useState<{ shot: RedrawShot; prompt: string } | null>(null);
    const [cell, setCell] = useState<{ shot: RedrawShot; index: number } | null>(null);
    const [aiCell, setAiCell] = useState<{ shot: RedrawShot; index: number; note: string } | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const shots = project.shots.filter((shot) => shot.precise?.grid);
    const sourceStyle = project.settings.gridStyle || project.settings.localization?.style.name ? null : project.creative?.sourceStyle;
    if (!shots.length) return <p className="fastai-redraw-muted">片段转码完成后自动生成原宫格；确认台词、设定图出完后逐镜头重画新宫格。</p>;
    return (
        <div className="fastai-redraw-shots">
            {sourceStyle ? (
                <p className="fastai-redraw-muted">
                    沿用原片画风：{sourceStyle.name}
                    {sourceStyle.description ? `。${sourceStyle.description}` : ""}
                </p>
            ) : null}
            <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg"
                hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file || !cell) return;
                    const target = cell;
                    void act(
                        async () => {
                            const resource = await uploadResourceFile(file, "image", { fileName: file.name });
                            return replaceRedrawGridCell(project.id, target.shot.id, { cell: target.index, version: target.shot.precise?.gridVersion ?? 0, resourceId: resource.id });
                        },
                        target.index === 0 ? "已替换第 1 格，首帧重新裁切，视觉脚本和视频会重做" : `已替换第 ${target.index + 1} 格`,
                    );
                }}
            />
            {shots.map((shot) => {
                const ps = shot.precise!;
                const grid = ps.grid!;
                return (
                    <article key={shot.id} className="fastai-redraw-shot" data-redraw-shot={shot.idx + 1}>
                        <header className="fastai-redraw-row">
                            <strong>镜头 {shot.idx + 1}</strong>
                            <span className="fastai-redraw-muted">
                                原片 {formatRedrawDuration(shot.sourceEndMs - shot.sourceStartMs)} · {grid.cells.length} 帧 · {grid.rows} 行 {grid.cols} 列{ps.gridVersion ? ` · 第 ${ps.gridVersion} 版` : ""}
                            </span>
                            {ps.gridState === "failed" ? <Tag color="error">新宫格失败</Tag> : null}
                            {ps.layoutWarning ? <Tag color="warning">版式要看</Tag> : null}
                            {typeof ps.layoutScore === "number" && ps.layoutScore > 0 ? <span className="fastai-redraw-tag">构图相似度 {ps.layoutScore.toFixed(2)}</span> : null}
                            <span className="fastai-redraw-spacer" />
                            <Button size="small" disabled={busy || !ps.gridPrompt} onClick={() => setEdit({ shot, prompt: ps.gridPrompt?.prompt ?? "" })}>
                                改提示词重做
                            </Button>
                            <Button size="small" disabled={busy} onClick={() => void act(() => redoRedrawShotGrid(project.id, shot.id, { rewrite: true }), "已安排重做，点「继续」开始")}>
                                重写提示词并重做
                            </Button>
                        </header>
                        <div className="fastai-redraw-grid-row">
                            <figure>
                                {shot.gridResourceId ? <img src={resourceFileUrl(shot.gridResourceId)} alt={`镜头 ${shot.idx + 1} 原宫格`} loading="lazy" /> : null}
                                <figcaption>原宫格（每 3 秒一帧）</figcaption>
                            </figure>
                            <figure>
                                {ps.newGridResourceId ? <img src={resourceFileUrl(ps.newGridResourceId)} alt={`镜头 ${shot.idx + 1} 新宫格`} loading="lazy" /> : <div className="fastai-redraw-placeholder">还没有新宫格</div>}
                                <figcaption>新宫格</figcaption>
                            </figure>
                            <figure className="fastai-redraw-first-frame">
                                {ps.firstFrameResourceId ? <img src={resourceFileUrl(ps.firstFrameResourceId)} alt={`镜头 ${shot.idx + 1} 首帧`} loading="lazy" /> : <div className="fastai-redraw-placeholder">还没有首帧</div>}
                                <figcaption>首帧（视频开场构图）</figcaption>
                            </figure>
                        </div>
                        {ps.newGridResourceId ? (
                            <div className="fastai-redraw-row">
                                <span className="fastai-redraw-muted">上传图片替换一格：</span>
                                {grid.cells.map((c) => (
                                    <Button
                                        key={c.index}
                                        size="small"
                                        disabled={busy}
                                        title={`第 ${c.index + 1} 格（${c.time.toFixed(1)} 秒）`}
                                        onClick={() => {
                                            setCell({ shot, index: c.index });
                                            fileRef.current?.click();
                                        }}
                                    >
                                        第 {c.index + 1} 格
                                    </Button>
                                ))}
                            </div>
                        ) : null}
                        {ps.newGridResourceId ? (
                            <div className="fastai-redraw-row">
                                <span className="fastai-redraw-muted">AI 只重画一格：</span>
                                {grid.cells.map((c) => (
                                    <Button key={c.index} size="small" disabled={busy || !!ps.cellRedo} onClick={() => setAiCell({ shot, index: c.index, note: "" })}>
                                        第 {c.index + 1} 格
                                    </Button>
                                ))}
                                {ps.cellRedo && !ps.cellRedo.error ? <Tag color="processing">第 {ps.cellRedo.cell + 1} 格重画中</Tag> : null}
                            </div>
                        ) : null}
                        {ps.cellRedo?.error ? (
                            <p className="fastai-redraw-error">
                                第 {ps.cellRedo.cell + 1} 格重画失败：{ps.cellRedo.error}
                            </p>
                        ) : null}
                        {ps.layoutWarning ? <p className="fastai-redraw-error">{ps.layoutWarning}</p> : null}
                        {ps.gridError ? <p className="fastai-redraw-error">{ps.gridError}</p> : null}
                        {grid.warnings?.length ? <p className="fastai-redraw-muted">取帧：{grid.warnings.join("；")}</p> : null}
                        {ps.gridRefs?.length ? (
                            <p className="fastai-redraw-muted">
                                参考图：{ps.gridRefs.map((ref) => `${ref.label} ${ref.name}`).join("、")}
                                {ps.gridLeftOut?.length ? `；没放进去：${ps.gridLeftOut.join("、")}` : ""}
                            </p>
                        ) : null}
                        {ps.gridPrompt ? (
                            <details>
                                <summary className="fastai-redraw-muted">宫格提示词</summary>
                                <pre className="fastai-redraw-pre">{ps.gridPrompt.prompt}</pre>
                                <p className="fastai-redraw-muted">不要出现：{ps.gridPrompt.negative}</p>
                            </details>
                        ) : null}
                    </article>
                );
            })}
            <AppModal
                open={!!aiCell}
                title={`AI 重画镜头 ${(aiCell?.shot.idx ?? 0) + 1} 第 ${(aiCell?.index ?? 0) + 1} 格`}
                okText="重画"
                cancelText="取消"
                onCancel={() => setAiCell(null)}
                onOk={async () => {
                    if (!aiCell) return;
                    const done = aiCell.index === 0 ? "已安排重画，第 1 格变了首帧、视觉脚本和视频都会重做，点「继续」开始" : "已安排重画，点「继续」开始";
                    if (await act(() => replaceRedrawGridCell(project.id, aiCell.shot.id, { cell: aiCell.index, version: aiCell.shot.precise?.gridVersion ?? 0, mode: "ai", note: aiCell.note }), done)) setAiCell(null);
                }}
            >
                {aiCell ? <Input.TextArea rows={3} maxLength={300} placeholder="可不填：这一格哪里不对，比如“人物朝向反了”“多了一个人”" value={aiCell.note} onChange={(event) => setAiCell({ ...aiCell, note: event.target.value })} /> : null}
            </AppModal>
            <AppModal
                open={!!edit}
                title={`镜头 ${(edit?.shot.idx ?? 0) + 1} 宫格提示词`}
                width={760}
                okText="按这个提示词重做"
                cancelText="取消"
                onCancel={() => setEdit(null)}
                onOk={async () => {
                    if (!edit) return;
                    if (edit.prompt.trim().length < 20) return void message.warning("提示词太短");
                    if (await act(() => redoRedrawShotGrid(project.id, edit.shot.id, { prompt: edit.prompt }), "已安排重做，点「继续」开始")) setEdit(null);
                }}
            >
                {edit ? <Input.TextArea rows={14} maxLength={6000} value={edit.prompt} onChange={(event) => setEdit({ ...edit, prompt: event.target.value })} /> : null}
            </AppModal>
        </div>
    );
}

/** 精准转绘的镜头视频页：首帧出片、台词复核与口型检查。 */
export function PreciseVideosPanel({ project, busy, act }: PanelProps) {
    const [selected, setSelected] = useState<string[]>([]);
    const [redo, setRedo] = useState<{ shot: RedrawShot; note: string } | null>(null);
    const [uploadShot, setUploadShot] = useState<RedrawShot | null>(null);
    const uploadRef = useRef<HTMLInputElement>(null);
    const shots = project.shots.filter((shot) => shot.precise?.visual);
    if (!shots.length) return <p className="fastai-redraw-muted">新宫格和首帧出完后，逐镜头写视觉脚本并出片。</p>;
    const names = new Map(project.assets.map((asset) => [asset.key, asset.name]));
    return (
        <div className="fastai-redraw-shots">
            <input
                ref={uploadRef}
                type="file"
                accept="video/*"
                hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file || !uploadShot) return;
                    const shot = uploadShot;
                    void act(async () => {
                        const resource = await uploadResourceFile(file, "video", { fileName: file.name });
                        return uploadRedrawShotVideo(project.id, shot.id, resource.id);
                    }, "已替换，复核后重新导出成片");
                }}
            />
            <ShotToolbar project={project} busy={busy} act={act} shots={shots} selected={selected} onSelect={setSelected}>
                <EraseAllSubtitlesButton project={project} busy={busy} act={act} />
            </ShotToolbar>
            {shots.map((shot) => {
                const ps = shot.precise!;
                const check = shot.lineCheck;
                const state = redrawShotRendering(project, shot) ? { label: "出片中", color: "processing" } : (VIDEO_STATE[shot.videoState] ?? VIDEO_STATE[""]);
                return (
                    <article key={shot.id} className="fastai-redraw-shot" data-redraw-shot={shot.idx + 1}>
                        <header className="fastai-redraw-row">
                            <Checkbox checked={selected.includes(shot.id)} onChange={(event) => setSelected((prev) => (event.target.checked ? [...prev, shot.id] : prev.filter((id) => id !== shot.id)))}>
                                <strong>镜头 {shot.idx + 1}</strong>
                            </Checkbox>
                            <span className="fastai-redraw-muted">
                                原片 {formatRedrawDuration(shot.sourceEndMs - shot.sourceStartMs)}
                                {shot.videoSeconds ? ` · 请求 ${shot.videoSeconds} 秒，导出按原片时长裁切` : ""}
                            </span>
                            {state.color ? <Tag color={state.color}>{state.label}</Tag> : <span className="fastai-redraw-tag">{state.label}</span>}
                            {check ? <Tag color={check.pass ? "success" : "warning"}>{check.pass ? "台词复核通过" : "台词复核没过"}</Tag> : null}
                            {ps.lipOffset >= 0 ? <Tag color={ps.lipNote ? "warning" : "success"}>开口偏差 {ps.lipOffset.toFixed(2)} 秒</Tag> : null}
                            <span className="fastai-redraw-spacer" />
                            <CorrectShotButton project={project} shot={shot} busy={busy} act={act} />
                            <Button size="small" disabled={busy} onClick={() => setRedo({ shot, note: shot.videoNote })}>
                                重做视频
                            </Button>
                            <Button
                                size="small"
                                disabled={busy}
                                onClick={() => {
                                    setUploadShot(shot);
                                    uploadRef.current?.click();
                                }}
                            >
                                上传替换
                            </Button>
                            <EraseSubtitleButtons project={project} shot={shot} busy={busy} act={act} />
                        </header>
                        <CorrectionNote shot={shot} />
                        <ShotReviewBar project={project} busy={busy} act={act} shot={shot} />
                        <div className="fastai-redraw-shot-studio">
                            <ShotCompare rendering={redrawShotRendering(project, shot)} shot={shot} refs={ps.videoRefs ?? []} poster={ps.firstFrameResourceId} />
                            <div className="fastai-redraw-shot-text">
                                {ps.visual?.synopsis ? <p>{ps.visual.synopsis}</p> : null}
                                <ol className="fastai-redraw-script">
                                    {ps.visual?.beats.map((beat, k) => (
                                        <li key={k}>
                                            <b>
                                                {beat.start.toFixed(1)}–{beat.end.toFixed(1)} 秒
                                            </b>{" "}
                                            {[beat.lens.size, beat.lens.angle, beat.lens.move].filter(Boolean).join(" · ")}：{beat.picture}
                                        </li>
                                    ))}
                                </ol>
                                <ol className="fastai-redraw-script">
                                    {(shot.script?.lines ?? []).map((line) => {
                                        const bad = check?.missing?.includes(line.no) || check?.typos?.includes(line.no);
                                        return (
                                            <li key={line.no} data-bad={bad ? "true" : undefined}>
                                                <b>{names.get(line.speaker) ?? (line.speaker === "narrator" ? "旁白" : line.speaker)}</b>
                                                {typeof line.start === "number" ? `（${line.start.toFixed(1)} 秒）` : ""}：{line.text}
                                            </li>
                                        );
                                    })}
                                </ol>
                                {ps.lipNote ? <p className="fastai-redraw-error">{ps.lipNote}</p> : null}
                                {check?.problems?.length ? <p className="fastai-redraw-error">{check.problems.join("；")}</p> : null}
                                {shot.videoError ? <p className="fastai-redraw-error">{shot.videoError}</p> : null}
                                {ps.videoRefs?.length ? (
                                    <p className="fastai-redraw-muted">
                                        参考图：{ps.videoRefs.map((ref) => `${ref.label} ${ref.name}`).join("、")}
                                        {ps.videoLeftOut?.length ? `；没放进去：${ps.videoLeftOut.join("、")}` : ""}
                                    </p>
                                ) : null}
                                {shot.videoPrompt ? (
                                    <details>
                                        <summary className="fastai-redraw-muted">生成视频时实际发送的内容</summary>
                                        <pre className="fastai-redraw-pre">{shot.videoPrompt}</pre>
                                    </details>
                                ) : null}
                            </div>
                        </div>
                    </article>
                );
            })}
            <AppModal
                open={!!redo}
                title={`重做镜头 ${(redo?.shot.idx ?? 0) + 1} 的视频`}
                okText="重做"
                cancelText="取消"
                onCancel={() => setRedo(null)}
                onOk={async () => redo && (await act(() => redoRedrawShotVideo(project.id, redo.shot.id, redo.note), "已安排重做，点「继续」开始")) && setRedo(null)}
            >
                {redo ? <Input.TextArea rows={3} maxLength={300} placeholder="可不填：这次要特别注意什么，比如“第二句开口晚了”" value={redo.note} onChange={(event) => setRedo({ ...redo, note: event.target.value })} /> : null}
            </AppModal>
        </div>
    );
}

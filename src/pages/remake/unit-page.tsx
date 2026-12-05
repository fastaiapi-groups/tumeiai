/** tumeiai: 视频复刻 · 单集页（播放器、节拍时间条、剧本、分镜；?run= 预览某次运行）。对应 drama 的 unit.html。 */
import { useRef, useState } from "react";
import { App, Button, Input, Segmented, Select } from "antd";
import { ChevronLeft, ChevronRight, Edit3, Film, Layers, Plus, X } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";
import { remakePost } from "@/services/api/remake-fastai";

import { Crumbs, dur, Notice, Pill, shortModel, Tag, tc, unitWord, useLabel, useRemakeAction, useRemakePage, when } from "./remake-shared";
import "./remake.css";

/** 单元视频：drama 给 [地址, 起点偏移]（整部一个文件时单元是整部版里的一段）。 */
export function useUnitPlayer(video?: [string, number] | null) {
    const ref = useRef<HTMLVideoElement>(null);
    const offset = video?.[1] ?? 0;
    const seek = (t?: number | null) => {
        if (!ref.current || t === null || t === undefined) return;
        ref.current.currentTime = Math.max(0, t + offset);
        void ref.current.play().catch(() => undefined);
    };
    const now = () => (ref.current ? Math.max(0, ref.current.currentTime - offset) : 0);
    const el = video ? (
        <video ref={ref} className="remake-video" src={`${video[0]}${video[1] ? `#t=${video[1]}` : ""}`} controls preload="metadata" playsInline />
    ) : (
        <div className="remake-empty remake-panel">
            <Film size={28} />
            <div>没有原片</div>
            <div className="remake-xs remake-faint">导入的数据没有视频；有原片的作品会在这里播放。</div>
        </div>
    );
    return { ref, seek, now, el, offset };
}

const BEAT_COLORS = ["#6366f1", "#ec4899", "#f59e0b", "#10b981", "#06b6d4", "#8b5cf6", "#ef4444", "#84cc16"];

export default function RemakeUnitPage() {
    const { pid = "", n = "" } = useParams();
    const [search] = useSearchParams();
    const run = search.get("run");
    const navigate = useNavigate();
    const label = useLabel();
    const page = useRemakePage(`/p/${pid}/u/${n}`, { run });
    const [tab, setTab] = useState<"script" | "shots">("script");
    const player = useUnitPlayer(page.data?.video);

    if (page.isLoading)
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取" />
            </WorkspacePage>
        );
    if (page.isError || !page.data)
        return (
            <WorkspacePage>
                <WorkspaceErrorState description={page.error instanceof Error ? page.error.message : "暂时无法读取。"} onRetry={() => void page.refetch()} />
            </WorkspacePage>
        );
    const d = page.data;
    const p = d.p;
    const ep = d.ep;
    const num = Number(n);
    const word = unitWord(p.form);
    const names: Record<string, string> = d.names ?? {};
    const numbers: number[] = d.numbers ?? [];
    const i = numbers.indexOf(num);
    const preview = d.preview;
    const beatTypes = Array.from(new Set((d.lanes ?? []).map((it: any) => it.beat.type))) as string[];
    const color = (t: string) => BEAT_COLORS[Math.max(0, beatTypes.indexOf(t)) % BEAT_COLORS.length];
    const nLanes = d.lanes?.length ? Math.max(...d.lanes.map((it: any) => it.lane)) + 1 : 0;

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: `第 ${n} ${word}` }]} />
            <PageHeader
                title={`第 ${n} ${word}${ep?.title ? ` · ${ep.title}` : ""}`}
                meta={
                    <span className="remake-row">
                        {d.status ? <Pill tone={d.status[1]}>{d.status[0]}</Pill> : null}
                        {ep?.duration ? <span>{dur(ep.duration)}</span> : null}
                        {preview ? <Pill tone="accent">预览运行</Pill> : null}
                        {ep?.analysis?.run ? (
                            <span className="remake-small" title={ep.analysis.run.run_id}>
                                {preview ? "这次运行" : "采纳"}：{shortModel(ep.analysis.run.model)} · {when(ep.analysis.run.created_at)}
                            </span>
                        ) : null}
                    </span>
                }
                actions={
                    <>
                        {!preview ? (
                            <Button icon={<Edit3 size={14} />} onClick={() => navigate(`/remake/${pid}/units/${n}/review`)}>
                                台词校对
                            </Button>
                        ) : null}
                        {d.has_runs ? (
                            <Button icon={<Layers size={14} />} onClick={() => navigate(`/remake/${pid}/units/${n}/runs`)}>
                                运行记录
                            </Button>
                        ) : null}
                    </>
                }
            />
            {d.msg ? <Notice>{d.msg}</Notice> : null}
            {preview && d.preview_old ? (
                <Notice tone="warning">
                    运行 <span className="remake-mono">{preview.run_id}</span> 是旧运行：台词来自字幕 OCR，编号对不上抄写结果，不能再拼装、采纳，下面只有概要和抄写的台词。请重新分集解析；
                    <Link className="remake-link" to={`/remake/${pid}/units/${n}`}>
                        回到当前数据
                    </Link>
                    。
                </Notice>
            ) : preview ? (
                <Notice>
                    只读预览：运行 <span className="remake-mono">{preview.run_id}</span>（{preview.model}
                    {preview.prompt_version ? ` · ${preview.prompt_version}` : ""}）的结果，没有写进数据，也没盖人工指定的说话人、景别、节拍。觉得好就到
                    <Link className="remake-link" to={`/remake/${pid}/units/${n}/runs`}>
                        运行记录
                    </Link>
                    里采纳；
                    <Link className="remake-link" to={`/remake/${pid}/units/${n}`}>
                        回到当前数据
                    </Link>
                    。
                </Notice>
            ) : null}
            <div className="remake-row" style={{ marginBottom: 16 }}>
                <Button size="small" icon={<ChevronLeft size={14} />} disabled={i <= 0} onClick={() => navigate(`/remake/${pid}/units/${numbers[i - 1]}`)} aria-label={`上一${word}`} />
                <Select size="small" value={num} style={{ width: 110 }} onChange={(x) => navigate(`/remake/${pid}/units/${x}`)} options={numbers.map((x) => ({ value: x, label: `第 ${x} ${word}` }))} />
                <Button size="small" icon={<ChevronRight size={14} />} disabled={i < 0 || i + 1 >= numbers.length} onClick={() => navigate(`/remake/${pid}/units/${numbers[i + 1]}`)} aria-label={`下一${word}`} />
                <span className="remake-xs remake-muted">
                    共 {numbers.length} {word}
                </span>
            </div>

            <div className="remake-grid-two" style={{ gridTemplateColumns: "minmax(300px, 2fr) minmax(360px, 3fr)" }}>
                <div style={{ position: "sticky", top: 12, display: "flex", flexDirection: "column", gap: 12 }}>
                    {player.el}
                    {nLanes ? (
                        <div aria-label="节拍时间条">
                            {Array.from({ length: nLanes }, (_, lane) => (
                                <div key={lane} style={{ position: "relative", height: 14, margin: "3px 0", background: "var(--surface-subtle, rgba(0,0,0,.05))", borderRadius: 4 }}>
                                    {d.lanes
                                        .filter((it: any) => it.lane === lane)
                                        .map((it: any, k: number) => (
                                            <button
                                                key={k}
                                                type="button"
                                                onClick={() => player.seek(it.beat.start)}
                                                title={`${label(it.beat.type, "BeatType")} ${tc(it.beat.start)}：${it.beat.description}`}
                                                style={{ position: "absolute", top: 0, bottom: 0, left: `${it.left}%`, width: `${Math.max(it.width, 0.6)}%`, background: color(it.beat.type), border: 0, borderRadius: 3, cursor: "pointer" }}
                                            />
                                        ))}
                                </div>
                            ))}
                            <div className="remake-row remake-xs remake-muted" style={{ justifyContent: "space-between" }}>
                                <span>0:00.0</span>
                                <span>{tc(d.total)}</span>
                            </div>
                            <div className="remake-row remake-xs">
                                {beatTypes.map((t) => (
                                    <span key={t} className="remake-row" style={{ gap: 4 }}>
                                        <i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: color(t) }} />
                                        {label(t, "BeatType")}
                                    </span>
                                ))}
                            </div>
                        </div>
                    ) : null}
                    {ep ? <EpisodeInfo pid={pid} n={n} d={d} ep={ep} seek={player.seek} now={player.now} color={color} /> : null}
                </div>

                <div style={{ minWidth: 0 }}>
                    {!ep ? (
                        <div className="remake-empty">还没有解析结果：在作品页勾选这一{word}，点「解析所选」。</div>
                    ) : (
                        <>
                            <Segmented
                                value={tab}
                                onChange={(v) => setTab(v as "script" | "shots")}
                                options={[
                                    { value: "script", label: "剧本" },
                                    { value: "shots", label: "分镜" },
                                ]}
                                style={{ marginBottom: 14 }}
                            />
                            {tab === "script" ? <Script d={d} ep={ep} names={names} seek={player.seek} word={word} /> : <Shots pid={pid} n={n} d={d} ep={ep} names={names} seek={player.seek} />}
                        </>
                    )}
                </div>
            </div>
        </WorkspacePage>
    );
}

function EpisodeInfo({ pid, n, d, ep, seek, now, color }: { pid: string; n: string; d: any; ep: any; seek: (t?: number) => void; now: () => number; color: (t: string) => string }) {
    const label = useLabel();
    const { modal } = App.useApp();
    const { run, pending } = useRemakeAction();
    const [beat, setBeat] = useState({ type: d.beat_types?.[0]?.[0] ?? "", start: "", end: "", description: "" });
    return (
        <section className="remake-panel">
            <p style={{ margin: 0 }}>{ep.summary || "还没有概要"}</p>
            {ep.cliffhanger ? (
                <p className="remake-small" style={{ margin: 0 }}>
                    <Pill tone="accent">结尾悬念</Pill> {ep.cliffhanger}
                </p>
            ) : null}
            {ep.beats?.length || d.can_edit ? (
                <details>
                    <summary className="remake-small remake-muted" style={{ cursor: "pointer" }}>
                        节拍 {ep.beats?.length ?? 0} 个{d.can_edit ? " · 可增删" : ""}
                    </summary>
                    {(ep.beats ?? []).map((b: any, k: number) => (
                        <div key={k} className="remake-row remake-small" style={{ flexWrap: "nowrap", alignItems: "flex-start", padding: "4px 0", cursor: "pointer" }} onClick={() => seek(b.start)}>
                            <span className="remake-row" style={{ gap: 4, flex: "none" }}>
                                <i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: color(b.type) }} />
                                {label(b.type, "BeatType")}
                            </span>
                            <span className="remake-grow">
                                <span className="remake-mono">{tc(b.start)}</span> {b.description}
                                {b.secret_id ? <Tag>{b.secret_id}</Tag> : null}
                            </span>
                            {d.can_edit ? (
                                <Button
                                    size="small"
                                    type="text"
                                    icon={<X size={12} />}
                                    aria-label="删掉这个节拍"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        modal.confirm({ title: "删掉这个节拍？", okText: "删掉", cancelText: "取消", onOk: () => run(`/p/${pid}/u/${n}/beats/delete`, { type: b.type, start: b.start ?? "", description: b.description }) });
                                    }}
                                />
                            ) : null}
                        </div>
                    ))}
                    {d.can_edit ? (
                        <div className="remake-row" style={{ marginTop: 8 }}>
                            <Select size="small" value={beat.type} onChange={(type) => setBeat({ ...beat, type })} options={(d.beat_types ?? []).map(([k, v]: [string, string]) => ({ value: k, label: v }))} style={{ width: 100 }} />
                            <Input size="small" placeholder="开始" style={{ width: 80 }} value={beat.start} onFocus={() => !beat.start && setBeat({ ...beat, start: now().toFixed(1) })} onChange={(e) => setBeat({ ...beat, start: e.target.value })} />
                            <Input size="small" placeholder="结束（可空）" style={{ width: 100 }} value={beat.end} onChange={(e) => setBeat({ ...beat, end: e.target.value })} />
                            <Input size="small" placeholder="发生了什么" style={{ flex: 1, minWidth: 140 }} value={beat.description} onChange={(e) => setBeat({ ...beat, description: e.target.value })} />
                            <Button
                                size="small"
                                icon={<Plus size={12} />}
                                loading={pending}
                                disabled={!beat.start || !beat.description}
                                onClick={async () => {
                                    await run(`/p/${pid}/u/${n}/beats/add`, beat, true);
                                    setBeat({ ...beat, start: "", end: "", description: "" });
                                }}
                            >
                                补一个
                            </Button>
                        </div>
                    ) : null}
                </details>
            ) : null}
            {ep.on_screen_texts?.length ? (
                <details>
                    <summary className="remake-small remake-muted" style={{ cursor: "pointer" }}>
                        屏幕文字 {ep.on_screen_texts.length} 条
                    </summary>
                    {ep.on_screen_texts.map((t: any, k: number) => (
                        <div key={k} className="remake-small" style={{ cursor: "pointer", padding: "2px 0" }} onClick={() => seek(t.start)}>
                            <span className="remake-mono">{tc(t.start)}</span> {t.text} <span className="remake-faint">· {label(t.kind, "OnScreenTextKind")}</span>
                        </div>
                    ))}
                </details>
            ) : null}
            {ep.music_cues?.length ? (
                <details>
                    <summary className="remake-small remake-muted" style={{ cursor: "pointer" }}>
                        音乐 {ep.music_cues.length} 段
                    </summary>
                    {ep.music_cues.map((m: any, k: number) => (
                        <div key={k} className="remake-small" style={{ cursor: "pointer", padding: "2px 0" }} onClick={() => seek(m.start)}>
                            <span className="remake-mono">{tc(m.start)}</span> {m.mood} <span className="remake-faint">· {label(m.function, "MusicFunction")}</span>
                        </div>
                    ))}
                </details>
            ) : null}
        </section>
    );
}

function Line({ ln, names, seek, word }: { ln: any; names: Record<string, string>; seek: (t?: number) => void; word: string }) {
    const label = useLabel();
    const ext = ln.ext ?? {};
    return (
        <div className="remake-row" style={{ flexWrap: "nowrap", alignItems: "flex-start", padding: "6px 10px", cursor: ln.start !== null && ln.start !== undefined ? "pointer" : undefined }} onClick={() => seek(ln.start)}>
            <span className="remake-mono remake-xs remake-muted" style={{ width: 56, flex: "none", paddingTop: 2 }}>
                {ln.start !== null && ln.start !== undefined ? tc(ln.start) : ""}
            </span>
            <div style={{ minWidth: 0 }}>
                <div className="remake-row remake-xs" style={{ gap: 6 }}>
                    {ln.speaker ? (
                        <b>{names[ln.speaker] ?? ln.speaker}</b>
                    ) : ln.type === "dialogue" || ext.speaker_hint ? (
                        <span style={{ color: "var(--color-warning, #d97706)" }} title={ext.speaker_pending}>
                            待确认{ext.speaker_hint ? `：${ext.speaker_hint}` : ""}
                        </span>
                    ) : null}
                    {ln.type !== "dialogue" ? <span className="remake-muted">{label(ln.type, "LineType")}</span> : null}
                    {ext.in_recap ? (
                        <span className="remake-muted" title={`开头这几句和上一${word}结尾的台词相同`}>
                            前情回顾
                        </span>
                    ) : ext.in_preview ? (
                        <span className="remake-muted" title={`结尾这几句和下一${word}开头的台词相同`}>
                            下集预告
                        </span>
                    ) : null}
                    {ln.delivery ? <span className="remake-muted">{ln.delivery}</span> : null}
                    {ln.text_source === "manual_fix" ? <span className="remake-link">人工修正</span> : ln.text_source === "manual_added" ? <span className="remake-link">人工补录</span> : null}
                </div>
                <div>{ln.text}</div>
            </div>
        </div>
    );
}

function Script({ d, ep, names, seek, word }: { d: any; ep: any; names: Record<string, string>; seek: (t?: number) => void; word: string }) {
    const label = useLabel();
    const locations: Record<string, string> = Object.fromEntries((d.pack?.drama?.locations ?? []).map((l: any) => [l.id, l.name]));
    if (!ep.scenes?.length) {
        if (!ep.lines?.length) return <div className="remake-empty">这一{word}只有概要，还没有场次和剧本。</div>;
        const pending = ep.lines.filter((l: any) => !l.speaker).length;
        return (
            <>
                <Notice>
                    这一{word}还没做分集解析，台词已抄好，场次和分镜要解析后才有。{!d.preview && d.p.input_mode !== "none" ? `在作品页勾选这一${word}，点「解析所选」。` : ""}
                </Notice>
                <section className="remake-panel" style={{ padding: "10px 0" }}>
                    <div className="remake-panel-head" style={{ padding: "0 12px" }}>
                        <h3>台词</h3>
                        <span className="remake-xs remake-muted">
                            {ep.lines.length} 句{pending ? ` · 说话人待确认 ${pending} 句` : ""}
                        </span>
                    </div>
                    {ep.lines.map((ln: any) => (
                        <Line key={ln.id} ln={ln} names={names} seek={seek} word={word} />
                    ))}
                </section>
            </>
        );
    }
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {ep.scenes.map((sc: any) => (
                <section key={sc.id} className="remake-panel" style={{ padding: "10px 0" }}>
                    <div className="remake-panel-head" style={{ padding: "0 12px" }}>
                        <h3>{sc.id}</h3>
                        <span className="remake-xs remake-muted">
                            {locations[sc.location_id] ?? ""}
                            {sc.time_of_day && sc.time_of_day !== "unknown" ? ` · ${label(sc.time_of_day, "TimeOfDay")}` : ""}
                            {sc.timeframe && sc.timeframe !== "present" ? (
                                <>
                                    {" · "}
                                    <Pill tone="accent">
                                        {label(sc.timeframe, "Timeframe")}
                                        {sc.story_time ? ` ${sc.story_time}` : ""}
                                    </Pill>
                                </>
                            ) : null}
                            {sc.start !== null && sc.start !== undefined ? ` · ${tc(sc.start)}–${tc(sc.end)}` : ""}
                        </span>
                    </div>
                    {sc.summary ? (
                        <p className="remake-small remake-muted" style={{ margin: "0 12px" }}>
                            {sc.summary}
                            {sc.characters?.length ? ` · ${sc.characters.map((c: string) => names[c] ?? c).join("、")}` : ""}
                        </p>
                    ) : null}
                    {(sc.lines ?? []).map((ln: any) => (
                        <Line key={ln.id} ln={ln} names={names} seek={seek} word={word} />
                    ))}
                </section>
            ))}
        </div>
    );
}

function Shots({ pid, n, d, ep, names, seek }: { pid: string; n: string; d: any; ep: any; names: Record<string, string>; seek: (t?: number) => void }) {
    const label = useLabel();
    const { message } = App.useApp();
    const [saved, setSaved] = useState<Record<string, string>>({});
    if (!ep.scenes?.length) return <div className="remake-empty">还没有分镜。</div>;
    const saveSize = async (id: string, cut: number, shot_size: string) => {
        try {
            const r = await remakePost<{ msg: string }>(`/p/${pid}/u/${n}/shot`, { cut, shot_size });
            setSaved({ ...saved, [id]: r.msg });
        } catch (e) {
            message.error(e instanceof Error ? e.message : "保存失败");
        }
    };
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {ep.scenes.map((sc: any) => (
                <section key={sc.id}>
                    <div className="remake-panel-head" style={{ marginBottom: 6 }}>
                        <h3 style={{ margin: 0, fontSize: 15 }}>{sc.id}</h3>
                        <span className="remake-xs remake-muted">{sc.shots?.length ?? 0} 个镜头</span>
                    </div>
                    <div className="remake-table-wrap">
                        <table className="remake-table">
                            <thead>
                                <tr>
                                    <th>画面</th>
                                    <th>镜头</th>
                                    <th>景别 / 角度 / 运镜</th>
                                    <th>描述</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(sc.shots ?? []).map((sh: any) => {
                                    const kf = d.keyframes?.[sh.id];
                                    const cut = (sh.ext?.cuts ?? [null])[0];
                                    const manual = sh.ext?.shot_size_by === "manual";
                                    return (
                                        <tr key={sh.id} onClick={() => seek(sh.start)} style={{ cursor: sh.start !== null && sh.start !== undefined ? "pointer" : undefined }}>
                                            <td style={{ width: 92 }}>{kf ? <img src={kf} alt={sh.id} loading="lazy" style={{ width: 84, borderRadius: 4 }} /> : <span className="remake-faint remake-xs">无图</span>}</td>
                                            <td style={{ whiteSpace: "nowrap" }}>
                                                <div className="remake-mono remake-small">{sh.id.split("_").at(-1)}</div>
                                                <div className="remake-xs remake-muted">{sh.start !== null && sh.start !== undefined ? `${tc(sh.start)}–${tc(sh.end)}` : sh.duration ? `${sh.duration} 秒` : ""}</div>
                                            </td>
                                            <td className="remake-small" style={{ whiteSpace: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                                                {d.can_edit && cut !== null && cut !== undefined ? (
                                                    <>
                                                        <Select
                                                            size="small"
                                                            style={{ minWidth: 110 }}
                                                            defaultValue={manual ? sh.shot_size : ""}
                                                            onChange={(v) => void saveSize(sh.id, cut, v)}
                                                            options={[{ value: "", label: manual ? "按解析结果" : label(sh.shot_size, "ShotSize") }, ...(d.shot_sizes ?? []).map(([k, v]: [string, string]) => ({ value: k, label: v }))]}
                                                        />
                                                        {saved[sh.id] ? <div className="remake-xs remake-muted">{saved[sh.id]}</div> : null}
                                                    </>
                                                ) : (
                                                    <>
                                                        {label(sh.shot_size, "ShotSize")}
                                                        {manual ? <Tag>人工</Tag> : null}
                                                    </>
                                                )}
                                                <div className="remake-xs remake-muted">
                                                    {label(sh.angle, "Angle")}
                                                    {sh.movement ? ` · ${label(sh.movement, "Movement")}` : ""}
                                                </div>
                                            </td>
                                            <td className="remake-small" style={{ minWidth: 200 }}>
                                                {sh.description}
                                                {(sh.subjects ?? []).map((s: any, k: number) => (
                                                    <div key={k} className="remake-xs remake-muted">
                                                        {names[s.character_id] ?? s.character_id}
                                                        {s.action ? `：${s.action}` : ""}
                                                        {s.expression ? `（${s.expression}）` : ""}
                                                    </div>
                                                ))}
                                                <div className="remake-xs remake-faint">
                                                    {sh.line_ids?.length ? `${sh.line_ids.length} 句台词` : ""}
                                                    {sh.sfx?.length ? ` · 音效：${sh.sfx.join("、")}` : ""}
                                                    {sh.transition && sh.transition !== "cut" ? ` · ${label(sh.transition, "Transition")}` : ""}
                                                    {(sh.content_flags ?? []).map((f: string) => ` · ${label(f, "ContentFlag")}`)}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            ))}
        </div>
    );
}

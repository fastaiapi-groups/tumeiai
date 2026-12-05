/** tumeiai: 视频复刻 · 作品页「单元」：切集确认、台词抄写、全片解析、合并校对、分集解析。对应 drama 的 tab_units.html。 */
import { useMemo, useRef, useState } from "react";
import { App, Button, Checkbox, Input, Select } from "antd";
import { Edit3, Layers, Play, Plus, RefreshCw, Sparkles, Upload, X } from "lucide-react";
import { Link } from "react-router";

import type { RemakeData } from "@/services/api/remake-fastai";

import { dur, mmss, money, Notice, Pill, remakeFile, RemakeModelPicker, shortModel, Tag, unitWord, useRemakeAction, when } from "./remake-shared";

type Row = { n: number; duration: number | null; n_lines: number; title?: string; summary?: string; status: string; tone: string; models: Record<string, number>; n_runs: number; origin?: string | null; running: boolean; todo: boolean };

export function UnitsTab({ pid, d }: { pid: string; d: RemakeData }) {
    const p = d.p;
    const word = unitWord(p.form);
    const rows: Row[] = d.rows ?? [];
    return (
        <>
            {p.input_mode === "single_file" ? <BoundsCard pid={pid} d={d} /> : null}
            {p.input_mode === "none" ? <Notice>这部作品是导入的数据，没有原片：可以浏览、导出，不能解析，也不能在网页上改。要修改请导出 zip，改好后再导入成一部新短剧。</Notice> : null}
            {d.can_global ? <StageCards pid={pid} d={d} /> : null}
            {d.merge_hint && d.can_global ? <MergeHint pid={pid} model={p.model} count={rows.length} word={word} /> : null}
            <UnitsTable pid={pid} d={d} rows={rows} />
        </>
    );
}

// ---------- 切集确认 ----------

function parseT(v: string) {
    const s = v.trim();
    if (!s) return NaN;
    if (s.includes(":")) {
        const [m, sec] = s.split(":");
        return Number(m) * 60 + Number(sec);
    }
    return Number(s);
}

function BoundsCard({ pid, d }: { pid: string; d: RemakeData }) {
    const p = d.p;
    const word = unitWord(p.form);
    const bounds = d.bounds as null | { status: string; method: string; note?: string; bounds: [number, number][]; splitting: boolean };
    const locked = !!bounds && bounds.status === "confirmed" && !d.can_rebound;
    const [rows, setRows] = useState<Array<{ start: string; end: string }>>(() => (bounds?.bounds ?? []).map(([a, b]) => ({ start: mmss(a), end: mmss(b) })));
    const [gaps, setGaps] = useState(false);
    const video = useRef<HTMLVideoElement>(null);
    const { run, pending } = useRemakeAction();
    const seek = (t: number) => {
        if (!video.current || Number.isNaN(t)) return;
        video.current.currentTime = Math.max(0, t);
        void video.current.play().catch(() => undefined);
    };
    const set = (i: number, k: "start" | "end", v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
    return (
        <section className="remake-panel" style={{ marginBottom: 20 }}>
            <div className="remake-panel-head">
                <h2>{p.form === "film" ? "切段" : "切集"}确认</h2>
                {bounds ? <Pill tone={bounds.status === "confirmed" ? "success" : "warning"}>{bounds.splitting ? "切分中" : bounds.status === "confirmed" ? "已确认" : "待确认"}</Pill> : null}
            </div>
            {!bounds ? (
                <p className="remake-muted">
                    整部一个文件：全片解析会提出{p.form === "film" ? "切段" : "切集"}点（{p.form === "film" ? "按场次、每段 5–10 分钟" : "按画面上的「第 X 集」标题卡和剧情"}），提出后在这里确认。
                </p>
            ) : (
                <>
                    <p className="remake-muted remake-small">
                        来源：{({ gemini: "全片解析", scenes: "场次边界", manual: "手动", title_card: "标题卡（旧）" } as Record<string, string>)[bounds.method] ?? bounds.method}
                        {bounds.note ? ` · ${bounds.note}` : ""}。时间可以写秒数（95.2）或 分:秒（1:35.2）；点 ▶ 跳到这一{word}的开头或结尾核对画面。
                        {bounds.status === "confirmed" ? (d.can_rebound ? "已确认过，还没开始分集解析，可以重新调整再切一次。" : `已经有分集解析结果，不能再调整（切点一变，各${word}的解析都对不上了）。`) : null}
                    </p>
                    <div className="remake-grid-two">
                        {d.full_video ? <video ref={video} className="remake-video" src={d.full_video} controls preload="metadata" playsInline /> : null}
                        <div className="remake-field">
                            <div className="remake-table-wrap">
                                <table className="remake-table">
                                    <thead>
                                        <tr>
                                            <th>{word}</th>
                                            <th>开始</th>
                                            <th>结束</th>
                                            <th>时长</th>
                                            <th className="remake-hide-sm">切点画面（前 / 后）</th>
                                            <th />
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {rows.map((r, i) => {
                                            const a = parseT(r.start);
                                            const b = parseT(r.end);
                                            return (
                                                <tr key={i}>
                                                    <td>{i + 1}</td>
                                                    <td>
                                                        <span className="remake-row">
                                                            <Input size="small" style={{ width: 90 }} value={r.start} disabled={locked} onChange={(e) => set(i, "start", e.target.value)} aria-label="开始" />
                                                            <Button size="small" type="text" onClick={() => seek(a)} title="跳到开头">
                                                                ▶
                                                            </Button>
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <span className="remake-row">
                                                            <Input size="small" style={{ width: 90 }} value={r.end} disabled={locked} onChange={(e) => set(i, "end", e.target.value)} aria-label="结束" />
                                                            <Button size="small" type="text" onClick={() => seek(b - 3)} title="跳到结尾前 3 秒">
                                                                ▶
                                                            </Button>
                                                        </span>
                                                    </td>
                                                    <td>{Number.isNaN(a) || Number.isNaN(b) ? "—" : dur(b - a)}</td>
                                                    <td className="remake-hide-sm remake-thumbs">
                                                        {i > 0 && !Number.isNaN(a) ? (
                                                            <>
                                                                <img loading="lazy" src={remakeFile(`/p/${pid}/frame.jpg?t=${Math.max(a - 1, 0).toFixed(1)}`)} alt="切点前" />
                                                                <img loading="lazy" src={remakeFile(`/p/${pid}/frame.jpg?t=${(a + 0.5).toFixed(1)}`)} alt="切点后" />
                                                            </>
                                                        ) : (
                                                            <span className="remake-faint remake-xs">开头</span>
                                                        )}
                                                    </td>
                                                    <td className="is-right">
                                                        {!locked && rows.length > 1 ? <Button size="small" type="text" icon={<X size={14} />} aria-label="删除这一行" onClick={() => setRows(rows.filter((_, j) => j !== i))} /> : null}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            {!locked ? (
                                <div className="remake-row" style={{ justifyContent: "space-between" }}>
                                    <span className="remake-row">
                                        <Button size="small" icon={<Plus size={14} />} onClick={() => setRows([...rows, { start: rows.at(-1)?.end ?? "", end: "" }])}>
                                            加一{word}
                                        </Button>
                                        <Checkbox checked={gaps} onChange={(e) => setGaps(e.target.checked)}>
                                            <span className="remake-small remake-muted">允许中间有空隙（有意跳过片头片尾）</span>
                                        </Checkbox>
                                    </span>
                                    <Button type="primary" size="small" disabled={bounds.splitting} loading={pending} onClick={() => void run(`/p/${pid}/boundaries`, { start: rows.map((r) => r.start), end: rows.map((r) => r.end), allow_gaps: gaps })}>
                                        {bounds.status === "confirmed" ? "重新确认并切分" : "确认并切分"}
                                    </Button>
                                </div>
                            ) : null}
                        </div>
                    </div>
                </>
            )}
        </section>
    );
}

// ---------- 抄写 / 全片 / 合并 ----------

function StageCards({ pid, d }: { pid: string; d: RemakeData }) {
    const p = d.p;
    const word = unitWord(p.form);
    const { modal } = App.useApp();
    const { run, pending } = useRemakeAction();
    const g = d.stage?.global ?? {};
    const m = d.stage?.merge ?? {};
    const lines = d.lines;
    const tr = lines?.transcripts;
    const [trModel, setTrModel] = useState<string>(lines?.model ?? p.model);
    const [fps, setFps] = useState<number>(lines?.fps ?? 1);
    const [gModel, setGModel] = useState<string>(p.model);
    const [mModel, setMModel] = useState<string>(p.model);
    const ask = (content: string, then: () => unknown) => modal.confirm({ title: "确认", content: <div style={{ whiteSpace: "pre-wrap" }}>{content}</div>, okText: "提交", cancelText: "取消", onOk: () => then() });
    return (
        <div className="remake-grid-three">
            {tr ? (
                <section className="remake-panel">
                    <div className="remake-panel-head">
                        <h3>台词抄写</h3>
                        <span className="remake-small remake-muted">模型抄写</span>
                    </div>
                    <p className="remake-small remake-muted">
                        已抄写 {tr.units}/{tr.total}
                        {tr.total === 1 && tr.units <= 1 && p.input_mode === "single_file" ? " 部" : ` ${word}`} · {tr.lines} 句 · {money(tr.cost_usd)}
                        {tr.copied_from ? "（复制自原剧，抄写花费记在原剧）" : ""}
                        {tr.models?.length ? ` · ${tr.models.map(shortModel).join("、")}` : ""}
                    </p>
                    <div className="remake-row">
                        <RemakeModelPicker size="sm" value={trModel} onChange={setTrModel} />
                        <Select size="small" value={fps} onChange={setFps} options={(lines.fps_options ?? []).map((f: number) => ({ value: f, label: `每秒 ${f} 帧` }))} />
                    </div>
                    <div className="remake-row">
                        {tr.units < tr.total ? (
                            <Button size="small" icon={<Sparkles size={12} />} loading={pending} onClick={() => void run(`/p/${pid}/transcribe`, { model: trModel, fps })}>
                                抄写缺的{word}
                            </Button>
                        ) : null}
                        {tr.units ? (
                            <Button
                                size="small"
                                type={tr.units < tr.total ? "text" : "default"}
                                icon={<RefreshCw size={12} />}
                                onClick={() =>
                                    ask(
                                        `全部 ${tr.total} ${word}重新抄写台词？已有的抄写结果会被替换（文字相同、时间相近的沿用原来的编号，人工改动照样对得上）。${lines.estimate ? `按现在的设置（${lines.model}、高分辨率、思考强度${lines.thinking}）大约要花 ${money(lines.estimate)}。` : ""}`,
                                        () => run(`/p/${pid}/transcribe`, { model: trModel, fps, force: true }),
                                    )
                                }
                            >
                                重新抄写
                            </Button>
                        ) : null}
                    </div>
                </section>
            ) : null}
            <section className="remake-panel">
                <div className="remake-panel-head">
                    <h3>全片解析</h3>
                    <Link className="remake-link remake-small" to={`/remake/${pid}/runs?stage=global`}>
                        {g.count ?? 0} 次运行 · 换采纳
                    </Link>
                </div>
                <p className="remake-small remake-muted">
                    {g.run
                        ? `采纳：${shortModel(g.run.model)}${g.run.prompt_version ? ` · ${g.run.prompt_version}` : ""} · ${when(g.run.finished_at || g.run.created_at)} · ${money(g.run.cost_usd)}${g.selected ? "" : "（最近一次成功）"}${g.count > 1 ? ` · 合计 ${money(g.cost)}` : ""}`
                        : "还没有成功的运行"}
                </p>
                <div className="remake-row">
                    <RemakeModelPicker size="sm" value={gModel} onChange={setGModel} />
                    <Button
                        size="small"
                        icon={<RefreshCw size={12} />}
                        onClick={() => ask(`${g.count ? "重新跑一次全片解析？" : "开始全片解析？"}${g.run?.cost_usd ? `上次花了 ${money(g.run.cost_usd)}。` : ""}`, () => run(`/p/${pid}/analyze/global`, { model: gModel }))}
                    >
                        {g.count ? "重新运行" : "运行"}
                    </Button>
                </div>
            </section>
            <section className="remake-panel">
                <div className="remake-panel-head">
                    <h3>合并校对</h3>
                    {m.count ? (
                        <Link className="remake-link remake-small" to={`/remake/${pid}/runs?stage=merge`}>
                            {m.count} 次运行 · 换采纳
                        </Link>
                    ) : null}
                </div>
                <p className="remake-small remake-muted">{m.run ? `采纳：${shortModel(m.run.model)} · ${when(m.run.finished_at || m.run.created_at)} · ${money(m.run.cost_usd)}` : "分集解析之后做：新角色并入、伏笔精确到场次、矛盾清单"}</p>
                <div className="remake-row">
                    <RemakeModelPicker size="sm" value={mModel} onChange={setMModel} />
                    <Button size="small" icon={<Layers size={12} />} onClick={() => ask("提交合并校对？", () => run(`/p/${pid}/analyze/merge`, { model: mModel }))}>
                        {m.count ? "重新运行" : "运行"}
                    </Button>
                </div>
                {m.run ? (
                    <div className="remake-row">
                        <Link to={`/remake/${pid}/produce`}>
                            <Button size="small" type="primary" icon={<Play size={12} />}>
                                按分镜生成视频
                            </Button>
                        </Link>
                        <Link to={`/remake/${pid}/manju`}>
                            <Button size="small" icon={<Upload size={12} />}>
                                导入漫剧
                            </Button>
                        </Link>
                    </div>
                ) : null}
            </section>
        </div>
    );
}

function MergeHint({ pid, model, count, word }: { pid: string; model: string; count: number; word: string }) {
    const { run, pending } = useRemakeAction();
    return (
        <Notice>
            <span className="remake-row" style={{ justifyContent: "space-between" }}>
                <span>
                    全部 {count} {word}都做完了分集解析，可以运行合并校对：新角色并入、伏笔精确到场次、秘密知情时间线、矛盾清单。
                </span>
                <Button size="small" icon={<Layers size={12} />} loading={pending} onClick={() => void run(`/p/${pid}/analyze/merge`, { model })}>
                    运行合并校对
                </Button>
            </span>
        </Notice>
    );
}

// ---------- 单元表 ----------

function UnitsTable({ pid, d, rows }: { pid: string; d: RemakeData; rows: Row[] }) {
    const p = d.p;
    const word = unitWord(p.form);
    const { modal, message } = App.useApp();
    const { run, pending } = useRemakeAction();
    const [picked, setPicked] = useState<number[]>([]);
    const [model, setModel] = useState<string>(p.model);
    const rates: Record<string, number> = d.rates ?? {};
    const all = useMemo(() => rows.map((r) => r.n), [rows]);
    const submit = (eps: number[], todo: boolean) => {
        if (!eps.length) return void message.warning(`请先勾选要解析的${word}`);
        const minutes = rows.filter((r) => eps.includes(r.n)).reduce((s, r) => s + (r.duration || 0), 0) / 60;
        const rate = rates[model];
        const cost = rate ? `，预计约 $${(minutes * rate).toFixed(2)}（按每分钟 $${rate.toFixed(3)} 估）` : "";
        modal.confirm({
            title: "提交分集解析",
            content: `将提交${todo ? `全部还没解析的 ${eps.length} ${word}` : `${eps.length} ${word}`}的分集解析（${model}），共 ${minutes.toFixed(1)} 分钟视频${cost}。同一${word}同一模型已在排队或运行的不会重复提交。`,
            okText: "提交",
            cancelText: "取消",
            onOk: () => run(`/p/${pid}/analyze/units`, { model, episodes: eps }),
        });
    };
    const empty =
        p.input_mode === "none"
            ? "导入的数据里没有单元。"
            : p.input_mode === "single_file" && d.bounds && d.bounds.status !== "confirmed"
              ? `确认上面的切${word}点后，切好的${word}会列在这里。`
              : p.input_mode === "single_file" && !d.bounds
                ? `全片解析提出切${word}点后在上面确认，切好的${word}会列在这里。`
                : "还没有单元清单：预处理完成后会列在这里。";
    return (
        <section className="remake-panel" style={{ padding: 0 }}>
            <div className="remake-panel-head" style={{ padding: "14px 16px 0" }}>
                <h3>
                    {rows.length} {word}
                </h3>
                {d.can_analyze ? (
                    <span className="remake-row">
                        <RemakeModelPicker size="sm" value={model} onChange={setModel} />
                        {d.todo_units ? (
                            <Button
                                size="small"
                                icon={<Sparkles size={14} />}
                                onClick={() =>
                                    submit(
                                        rows.filter((r) => r.todo).map((r) => r.n),
                                        true,
                                    )
                                }
                            >
                                解析全部未解析的（{d.todo_units} {word}）
                            </Button>
                        ) : null}
                        <Button size="small" type="primary" icon={<Sparkles size={14} />} loading={pending} onClick={() => submit(picked, false)}>
                            解析所选
                        </Button>
                    </span>
                ) : null}
            </div>
            {d.can_analyze ? (
                <p className="remake-hint" style={{ padding: "0 16px" }}>
                    开启短镜头自动采样时，费用预估按已知切点的最高采样率计算；尚无切点的单元按 24 帧/秒保守估算，实际用量以运行记录为准。
                </p>
            ) : null}
            {rows.length ? (
                <div style={{ overflowX: "auto" }}>
                    <table className="remake-table">
                        <thead>
                            <tr>
                                {d.can_analyze ? (
                                    <th style={{ width: 36 }}>
                                        <Checkbox checked={picked.length === all.length && all.length > 0} indeterminate={picked.length > 0 && picked.length < all.length} onChange={(e) => setPicked(e.target.checked ? all : [])} aria-label="全选" />
                                    </th>
                                ) : null}
                                <th>序号</th>
                                <th>时长</th>
                                <th>概要</th>
                                <th>状态</th>
                                <th className="remake-hide-sm">已有运行</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((r) => (
                                <tr key={r.n}>
                                    {d.can_analyze ? (
                                        <td>
                                            <Checkbox checked={picked.includes(r.n)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.n] : picked.filter((x) => x !== r.n))} aria-label={`选择第 ${r.n} ${word}`} />
                                        </td>
                                    ) : null}
                                    <td style={{ whiteSpace: "nowrap" }}>
                                        <Link className="remake-link" to={`/remake/${pid}/units/${r.n}`}>
                                            第 {r.n} {word}
                                        </Link>
                                        {r.title ? <div className="remake-xs remake-muted">{r.title}</div> : null}
                                        {r.origin ? (
                                            <div className="remake-xs remake-faint" title="建作品时的原文件">
                                                {r.origin.length > 28 ? `${r.origin.slice(0, 27)}…` : r.origin}
                                            </div>
                                        ) : null}
                                    </td>
                                    <td>{dur(r.duration)}</td>
                                    <td style={{ minWidth: 180 }}>
                                        <div className="remake-clamp">{r.summary || "—"}</div>
                                    </td>
                                    <td style={{ whiteSpace: "nowrap" }}>
                                        <Pill tone={r.tone}>{r.status}</Pill>
                                        {r.running ? <Pill tone="accent">解析中</Pill> : null}
                                        {r.n_lines ? <div className="remake-xs remake-faint">台词 {r.n_lines} 句</div> : null}
                                    </td>
                                    <td className="remake-hide-sm">
                                        {Object.keys(r.models).length ? (
                                            Object.entries(r.models).map(([x, c]) => (
                                                <Tag key={x}>
                                                    {shortModel(x)}
                                                    {c > 1 ? ` ×${c}` : ""}
                                                </Tag>
                                            ))
                                        ) : (
                                            <span className="remake-faint">—</span>
                                        )}
                                    </td>
                                    <td className="is-right" style={{ whiteSpace: "nowrap" }}>
                                        <Link to={`/remake/${pid}/units/${r.n}/review`}>
                                            <Button size="small" type="text" icon={<Edit3 size={14} />}>
                                                校对
                                            </Button>
                                        </Link>
                                        {r.n_runs ? (
                                            <Link to={`/remake/${pid}/units/${r.n}/runs`}>
                                                <Button size="small" type="text" icon={<Layers size={14} />}>
                                                    运行
                                                </Button>
                                            </Link>
                                        ) : null}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="remake-empty">
                    <p>{empty}</p>
                    {p.input_mode !== "none" ? (
                        <Button size="small" icon={<RefreshCw size={14} />} onClick={() => void run(`/p/${pid}/preprocess`)}>
                            重新预处理
                        </Button>
                    ) : null}
                </div>
            )}
            {d.can_analyze ? (
                <div className="remake-actions" style={{ padding: "0 16px 14px" }}>
                    <Button size="small" type="text" onClick={() => void run(`/p/${pid}/preprocess`)}>
                        重新预处理
                    </Button>
                </div>
            ) : null}
        </section>
    );
}

/** tumeiai: 视频复刻 · 作品页「角色表」：角色主表、编辑、补登记、认不出的说话人提示、各次全片解析的编号换算。对应 drama 的 tab_characters.html。 */
import { useState } from "react";
import { App, Button, Input, Select } from "antd";
import { Check, CheckCircle2, Edit3, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { Link } from "react-router";

import type { RemakeData } from "@/services/api/remake-fastai";

import { Notice, Pill, remakeFile, shortModel, Tag, tc, unitWord, useLabel, useRemakeAction, when } from "./remake-shared";

type Opt = [string, string];

export function CharactersTab({ pid, d }: { pid: string; d: RemakeData }) {
    const word = unitWord(d.p.form);
    const { run, pending } = useRemakeAction();
    if (!d.cm) return <div className="remake-empty">{d.cm_note}</div>;
    const rows: any[] = d.cm_rows ?? [];
    const roles: Opt[] = d.cm_roles ?? [];
    const genders: Opt[] = d.cm_genders ?? [];
    const targets = rows.filter((r) => !r.placeholder).map((r) => ({ value: r.e.id, label: `${r.e.id} ${r.e.name}` }));
    const stale: string[] = d.cm_stale ?? [];
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section>
                <div className="remake-panel-head">
                    <h2 style={{ margin: 0, fontSize: 16 }}>角色主表</h2>
                    <span className="remake-muted remake-small">{d.cm.characters?.length ?? 0} 个 · 编号以这里为准</span>
                </div>
                <p className="remake-small remake-muted">
                    每次全片解析的角色都按名字、别称对到这张表（错一个字也认）：对上的用表里的编号，对不上的登记成新角色（未确认）。所以换采纳、重新解析都不会把台词和说话人串到别人身上。没确认的条目，角色类型跟最近一次全片解析走；人工改过的条目记为
                    <b>已确认</b>
                    ，名字、别称、类型以人工为准，新的解析只给"建议别称"；<b>锁定</b>的还不接受错一个字的模糊匹配。模型给的叫法里，关系、身份评价、外貌服装在别的{word}多半是别人，系统把它们列成<b>描述</b>，不当别称；分错了到
                    <Link className="remake-link" to={`/remake/${pid}?tab=decisions`}>
                        系统判断
                    </Link>
                    里撤销，或直接加为别称。改动后数据立刻重建。
                </p>
                {stale.length ? (
                    <Notice tone="warning">
                        数据里的角色编号和主表对不上（{stale.slice(0, 4).join("；")}
                        {stale.length > 4 ? " 等" : ""}），台词数先不算。{" "}
                        <Button size="small" icon={<RefreshCw size={12} />} loading={pending} onClick={() => void run(`/p/${pid}/draft/rebuild`, { back: `/p/${pid}?tab=characters` })}>
                            重建数据
                        </Button>
                    </Notice>
                ) : null}
                <div className="remake-cards" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))" }}>
                    {rows.map((r) => (r.placeholder ? <Placeholder key={r.e.id} r={r} word={word} /> : <MasterCard key={r.e.id} pid={pid} r={r} frame={d.cm_frames?.[r.e.id]} roles={roles} genders={genders} word={word} />))}
                </div>
            </section>
            <AddCharacter pid={pid} roles={roles} genders={genders} />
            {d.cm_hints?.length ? <Hints pid={pid} hints={d.cm_hints} targets={targets} word={word} /> : null}
            {d.cm_columns?.length ? <Columns pid={pid} d={d} rows={rows} targets={targets} /> : null}
        </div>
    );
}

function Placeholder({ r, word }: { r: any; word: string }) {
    return (
        <div className="remake-card" style={{ cursor: "default", opacity: 0.85 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>
                <span className="remake-mono remake-small remake-muted">{r.e.id}</span> {r.e.name} <Tag>占位</Tag>
            </h3>
            <p className="remake-small remake-muted" style={{ margin: 0 }}>
                分集解析认不出说话人的对白暂时挂在这里{r.lines ? `（数据里 ${r.lines} 句）` : ""}。编号固定，重建数据也不变；请在各{word}的台词校对页指定真正的说话人。
            </p>
        </div>
    );
}

function sourceText(src: any) {
    switch (src?.kind) {
        case "manual":
            return "人工补登";
        case "global":
            return `来自全片解析 ${src.run} 的 ${src.model_id}`;
        case "unit":
            return src.key ? `分集解析登记的新角色（撤销了系统判断 ${src.key} 后单独登记）` : "分集解析登记的新角色";
        case "version":
            return `沿用以前存下的数据 ${src.version} 里的编号`;
        case "placeholder":
            return "认不出说话人的台词挂的占位角色";
        default:
            return "来源不明";
    }
}

function MasterCard({ pid, r, frame, roles, genders, word }: { pid: string; r: any; frame?: any; roles: Opt[]; genders: Opt[]; word: string }) {
    const e = r.e;
    const label = useLabel();
    const { modal } = App.useApp();
    const { run, pending } = useRemakeAction();
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState({ name: e.name, aliases: (e.aliases ?? []).join("、"), role_type: e.role_type, gender: e.gender, note: e.note ?? "" });
    const base = `/p/${pid}/characters/${e.id}`;
    const src = frame && !frame.missing ? remakeFile(`${base}/name-frame.jpg?v=${encodeURIComponent(`${frame.ocr_id}-${frame.start}-${frame.name}`)}`) : null;
    return (
        <div className="remake-card" id={`c-${e.id}`} style={{ cursor: "default" }}>
            <div className="remake-card-head">
                <h3>
                    <span className="remake-mono remake-small remake-muted">{e.id}</span> {e.name} <Pill tone={e.role_type === "lead" ? "accent" : e.role_type === "antagonist" ? "danger" : "neutral"}>{label(e.role_type, "RoleType")}</Pill>
                </h3>
                {e.locked ? <Pill tone="success">已锁定</Pill> : e.confirmed ? <Pill tone="success">已确认</Pill> : <Pill tone="warning">未确认</Pill>}
            </div>
            <div className="remake-small">
                {e.aliases?.length ? (
                    <>
                        <span className="remake-muted">别称：</span>
                        {e.aliases.join("、")}
                    </>
                ) : (
                    <span className="remake-faint">没有别称</span>
                )}
                {["male", "female", "other"].includes(e.gender) ? <span className="remake-muted"> · {label(e.gender, "Gender")}</span> : null}
            </div>
            {e.descriptors?.length ? (
                <div className="remake-small">
                    <span className="remake-muted">描述：</span>
                    {e.descriptors.join("、")}
                </div>
            ) : null}
            {e.note ? <div className="remake-small remake-muted">{e.note}</div> : null}
            {frame?.missing ? <div className="remake-xs remake-faint">台词里没有出现「{frame.missing.join("」「")}」，没有字幕截图</div> : null}
            {src ? (
                <figure style={{ margin: 0 }}>
                    <a href={src} target="_blank" rel="noopener noreferrer" title="看大图">
                        <img src={src} loading="lazy" alt={`第 ${frame.episode} ${word} ${tc(frame.start)} 的画面`} style={{ width: "100%", borderRadius: 6 }} />
                    </a>
                    <figcaption className="remake-xs">
                        <div className="remake-muted">
                            字幕截图 · 第 {frame.episode} {word} {tc(frame.start)}
                        </div>
                        <div>抄写的台词：「{frame.text}」</div>
                        <div className="remake-faint">
                            对着画面上的字核对「{frame.name}」{frame.alias ? "（别称）" : ""}的写法；抄错了就在下面「编辑」里改名（旧名字自动留作别称）
                        </div>
                    </figcaption>
                </figure>
            ) : null}
            <div className="remake-xs remake-muted">
                {r.lines ? `台词 ${r.lines} 句` : "数据里没有台词"} · {r.in_adopted ? "采纳的全片解析里有" : r.in_draft ? "数据里有" : "不在数据里"} · {sourceText(e.source)}
                {e.runs?.length ? ` · 出现在 ${e.runs.length} 次全片解析里` : ""}
            </div>
            {e.alias_suggestions?.length ? (
                <div className="remake-row remake-xs">
                    <span className="remake-muted">新解析里的叫法：</span>
                    {e.alias_suggestions.map((a: string) => (
                        <span key={a} className="remake-row" style={{ gap: 2 }}>
                            <Tag style={{ margin: 0 }}>{a}</Tag>
                            <Button size="small" icon={<Check size={12} />} onClick={() => void run(`${base}/suggestion`, { alias: a, accept: true })}>
                                加为别称
                            </Button>
                            <Button size="small" type="text" icon={<X size={12} />} title="忽略" onClick={() => void run(`${base}/suggestion`, { alias: a })} />
                        </span>
                    ))}
                </div>
            ) : null}
            <div className="remake-row">
                <Button size="small" type="text" icon={<Edit3 size={13} />} onClick={() => setEditing(!editing)}>
                    编辑
                </Button>
                {!e.confirmed ? (
                    <Button size="small" icon={<CheckCircle2 size={12} />} onClick={() => void run(`${base}/flags`, { action: "confirm" })}>
                        确认
                    </Button>
                ) : (
                    <Button size="small" type="text" onClick={() => void run(`${base}/flags`, { action: "unconfirm" })}>
                        取消确认
                    </Button>
                )}
                <Button size="small" type={e.locked ? "text" : "default"} onClick={() => void run(`${base}/flags`, { action: e.locked ? "unlock" : "lock" })}>
                    {e.locked ? "解锁" : "锁定"}
                </Button>
                {!r.lines && !r.in_adopted ? (
                    <Button
                        size="small"
                        type="text"
                        danger
                        icon={<Trash2 size={12} />}
                        onClick={() =>
                            modal.confirm({
                                title: `删掉 ${e.id}「${e.name}」？`,
                                content: "编号作废，不会再分配给别人。有运行或人工改动在用它时不能删。",
                                okText: "删掉",
                                okButtonProps: { danger: true },
                                cancelText: "取消",
                                onOk: () => run(`${base}/delete`),
                            })
                        }
                    >
                        删掉
                    </Button>
                ) : null}
            </div>
            {editing ? (
                <div className="remake-field" style={{ gap: 10 }}>
                    <label className="remake-field">
                        <span>名字</span>
                        <Input value={form.name} maxLength={40} onChange={(ev) => setForm({ ...form, name: ev.target.value })} />
                    </label>
                    <label className="remake-field">
                        <span>别称</span>
                        <Input value={form.aliases} onChange={(ev) => setForm({ ...form, aliases: ev.target.value })} />
                        <span className="remake-hint">用「、」隔开；台词里、说话人提示里怎么叫他都写上（包括错字）。关系、身份、外貌描述别写在这里。改名后旧名字自动留作别称</span>
                    </label>
                    <div className="remake-form-grid">
                        <label className="remake-field">
                            <span>角色类型</span>
                            <Select value={form.role_type} onChange={(v) => setForm({ ...form, role_type: v })} options={roles.map(([value, l]) => ({ value, label: l }))} />
                        </label>
                        <label className="remake-field">
                            <span>性别</span>
                            <Select value={form.gender} onChange={(v) => setForm({ ...form, gender: v })} options={genders.map(([value, l]) => ({ value, label: l }))} />
                        </label>
                    </div>
                    <label className="remake-field">
                        <span>备注</span>
                        <Input.TextArea rows={2} maxLength={500} value={form.note} placeholder="外貌、身份、和谁什么关系（分集解析认人用）" onChange={(ev) => setForm({ ...form, note: ev.target.value })} />
                    </label>
                    <div className="remake-row" style={{ justifyContent: "space-between" }}>
                        <span className="remake-xs remake-faint">保存后记为已确认</span>
                        <Button
                            type="primary"
                            size="small"
                            icon={<Check size={14} />}
                            loading={pending}
                            disabled={!form.name.trim()}
                            onClick={async () => {
                                await run(`${base}/edit`, form);
                                setEditing(false);
                            }}
                        >
                            保存
                        </Button>
                    </div>
                </div>
            ) : null}
        </div>
    );
}

function AddCharacter({ pid, roles, genders }: { pid: string; roles: Opt[]; genders: Opt[] }) {
    const { run, pending } = useRemakeAction();
    const empty = { name: "", aliases: "", role_type: "supporting", gender: "unknown", note: "" };
    const [f, setF] = useState(empty);
    return (
        <section className="remake-panel">
            <div className="remake-panel-head">
                <h3>补登记角色</h3>
                <span className="remake-muted remake-small">模型漏掉的有台词配角、只被提到的人物</span>
            </div>
            <div className="remake-form-grid">
                <label className="remake-field">
                    <span>名字</span>
                    <Input value={f.name} maxLength={40} placeholder="例如 小姨" onChange={(e) => setF({ ...f, name: e.target.value })} />
                </label>
                <label className="remake-field">
                    <span>别称</span>
                    <Input value={f.aliases} placeholder="用「、」隔开" onChange={(e) => setF({ ...f, aliases: e.target.value })} />
                </label>
                <label className="remake-field">
                    <span>角色类型</span>
                    <Select value={f.role_type} onChange={(v) => setF({ ...f, role_type: v })} options={roles.map(([value, l]) => ({ value, label: l }))} />
                </label>
                <label className="remake-field">
                    <span>性别</span>
                    <Select value={f.gender} onChange={(v) => setF({ ...f, gender: v })} options={genders.map(([value, l]) => ({ value, label: l }))} />
                </label>
            </div>
            <label className="remake-field">
                <span>备注</span>
                <Input value={f.note} maxLength={500} placeholder="外貌、身份、和谁什么关系（分集解析认人用）" onChange={(e) => setF({ ...f, note: e.target.value })} />
            </label>
            <div className="remake-row" style={{ justifyContent: "space-between" }}>
                <span className="remake-xs remake-faint">补登的角色记为已确认，数据里一定有它，台词校对页可以把它选为说话人。</span>
                <Button
                    type="primary"
                    size="small"
                    icon={<Plus size={14} />}
                    disabled={!f.name.trim()}
                    loading={pending}
                    onClick={async () => {
                        await run(`/p/${pid}/characters/add`, f);
                        setF(empty);
                    }}
                >
                    登记
                </Button>
            </div>
        </section>
    );
}

function TargetPick({ value, targets, allowNew = true, onSubmit, label }: { value?: string; targets: { value: string; label: string }[]; allowNew?: boolean; onSubmit: (v: string) => unknown; label: string }) {
    const [v, setV] = useState<string>(value ?? "new");
    return (
        <span className="remake-row">
            <Select size="small" style={{ minWidth: 160 }} value={v} onChange={setV} options={[...targets, ...(allowNew ? [{ value: "new", label: "登记为新角色" }] : [])]} />
            <Button size="small" onClick={() => void onSubmit(v)}>
                {label}
            </Button>
        </span>
    );
}

function Hints({ pid, hints, targets, word }: { pid: string; hints: any[]; targets: { value: string; label: string }[]; word: string }) {
    const { run } = useRemakeAction();
    return (
        <section className="remake-panel">
            <div className="remake-panel-head">
                <h3>认不出的说话人提示</h3>
                <span className="remake-muted remake-small">只有概要的{word}里没对上角色的台词，按出现次数排</span>
            </div>
            <div className="remake-table-wrap">
                <table className="remake-table">
                    <thead>
                        <tr>
                            <th>说话人提示</th>
                            <th className="is-right">句数</th>
                            <th className="remake-hide-sm">出现在</th>
                            <th>认作</th>
                        </tr>
                    </thead>
                    <tbody>
                        {hints.map((h) => (
                            <tr key={h.hint}>
                                <td>
                                    <b>{h.hint}</b>
                                </td>
                                <td className="is-right">{h.count}</td>
                                <td className="remake-small remake-muted remake-hide-sm">
                                    第 {h.episodes.slice(0, 8).join("、")}
                                    {h.episodes.length > 8 ? " 等" : ""} {word}
                                </td>
                                <td>
                                    <TargetPick targets={targets} label="认作" onSubmit={(target) => run(`/p/${pid}/characters/hint`, { hint: h.hint, target })} />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <p className="remake-xs remake-muted">认作已有角色 = 把提示加成它的别称（以后同样的提示自动对上）；选"登记为新角色"就用这个提示作名字登记一个。外貌描述（"穿黑西装的男子"）多半不该当别称，先到台词校对页看看是谁。</p>
        </section>
    );
}

function Columns({ pid, d, rows, targets }: { pid: string; d: RemakeData; rows: any[]; targets: { value: string; label: string }[] }) {
    const { run } = useRemakeAction();
    const how: Record<string, string> = d.cm_how ?? {};
    const cols: any[] = d.cm_columns;
    return (
        <section className="remake-panel">
            <div className="remake-panel-head">
                <h3>各次全片解析的编号换算</h3>
                <span className="remake-muted remake-small">模型给的编号 → 主表编号；橙色是和主表编号不同的</span>
            </div>
            <div className="remake-table-wrap">
                <table className="remake-table">
                    <thead>
                        <tr>
                            <th>主表</th>
                            {cols.map((col) => (
                                <th key={col.run.run_id} title={col.run.run_id}>
                                    {col.adopted ? <Pill tone="accent">采纳</Pill> : null}
                                    {when(col.run.finished_at || col.run.created_at)}
                                    <div className="remake-xs remake-faint">
                                        {shortModel(col.run.model)}
                                        {col.run.prompt_version ? ` · ${col.run.prompt_version}` : ""}
                                    </div>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r) => (
                            <tr key={r.e.id}>
                                <td style={{ whiteSpace: "nowrap" }}>
                                    <span className="remake-mono remake-small">{r.e.id}</span> {r.e.name}
                                </td>
                                {(r.cells ?? []).map((c: any, i: number) => (
                                    <td key={i} className="remake-mono remake-small">
                                        {c.model_id ? (
                                            <>
                                                <span style={c.model_id !== r.e.id ? { color: "var(--color-warning, #d97706)" } : undefined} title={`${c.name} · ${how[c.how] ?? c.how}`}>
                                                    {c.model_id}
                                                </span>
                                                {c.name && c.name !== r.e.name ? <span className="remake-xs remake-muted"> {c.name}</span> : null}
                                            </>
                                        ) : (
                                            <span className="remake-faint">·</span>
                                        )}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {cols.map((col) => (
                <details key={col.run.run_id}>
                    <summary className="remake-small remake-muted" style={{ cursor: "pointer" }}>
                        改{col.adopted ? "采纳的" : ""}全片解析 <span className="remake-mono">{col.run.run_id}</span> 的换算
                    </summary>
                    <table className="remake-table" style={{ marginTop: 8 }}>
                        <thead>
                            <tr>
                                <th>模型编号</th>
                                <th>这次的名字</th>
                                <th>怎么对上的</th>
                                <th>对到</th>
                            </tr>
                        </thead>
                        <tbody>
                            {Object.entries(col.names as Record<string, string>).map(([mid, name]) => (
                                <tr key={mid}>
                                    <td className="remake-mono remake-small">{mid}</td>
                                    <td>{name}</td>
                                    <td className="remake-small remake-muted">{how[col.how?.[mid]] ?? col.how?.[mid] ?? "—"}</td>
                                    <td>
                                        <TargetPick value={col.map?.[mid]} targets={targets} label="改" onSubmit={(target) => run(`/p/${pid}/characters/map`, { run_id: col.run.run_id, model_id: mid, target })} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <p className="remake-xs remake-faint">对到的角色已经被这次运行的另一个编号占着时，两边对调。改过的配对重新对齐时保留。</p>
                </details>
            ))}
        </section>
    );
}

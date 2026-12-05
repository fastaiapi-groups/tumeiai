/** tumeiai: 视频复刻 · 作品页「剧总览」：完整度、基本信息、世界观、角色（换参考图）、关系图、秘密、剧情线、场景道具。对应 drama 的 tab_overview.html。 */
import { useState } from "react";
import { Button, Input, Select } from "antd";
import { Image as ImageIcon } from "lucide-react";
import { Link } from "react-router";

import type { RemakeData } from "@/services/api/remake-fastai";

import { dur, Pill, Tag, tc, unitWord, useLabel, useRemakeAction } from "./remake-shared";

export function OverviewTab({ pid, d: page }: { pid: string; d: RemakeData }) {
    const label = useLabel();
    const pack = page.pack;
    if (!pack) return <div className="remake-empty">还没有可以查看的数据：全片解析完成后会自动生成这部剧的数据。</div>;
    const d = pack.drama;
    const word = unitWord(d.meta?.form);
    const names: Record<string, string> = Object.fromEntries((d.characters ?? []).map((c: any) => [c.id, c.name]));
    const where = (ref: any) => (
        <>
            <Tag>
                第 {ref.episode} {word}
                {ref.scene_id ? ` · ${ref.scene_id}` : ""}
            </Tag>
            {ref.description ? ` ${ref.description}` : ""}
        </>
    );
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {page.completeness ? <Completeness pid={pid} cp={page.completeness} word={word} /> : null}
            <div className="remake-grid-two">
                <section className="remake-panel">
                    <div className="remake-panel-head">
                        <h2>{d.title}</h2>
                        <span className="remake-row">
                            <Pill tone={d.variant?.kind === "adaptation" ? "accent" : "neutral"}>{label(d.variant?.kind, "VariantKind")}</Pill>
                            <Tag>
                                {d.variant?.language}
                                {d.variant?.market ? ` · ${d.variant.market}` : ""}
                            </Tag>
                        </span>
                    </div>
                    {d.original_title ? <p className="remake-muted remake-small">原片名：{d.original_title}</p> : null}
                    {d.meta?.logline ? <p style={{ fontSize: 16 }}>{d.meta.logline}</p> : null}
                    {d.meta?.genres?.length ? (
                        <div>
                            {d.meta.genres.map((g: string) => (
                                <Tag key={g}>{g}</Tag>
                            ))}
                        </div>
                    ) : null}
                    {d.meta?.synopsis ? <p className="remake-muted">{d.meta.synopsis}</p> : null}
                    <dl className="remake-kv">
                        <dt>形式</dt>
                        <dd>
                            {label(d.meta?.form, "Form")} · {d.meta?.unit_count} {word}
                            {d.meta?.total_duration ? ` · ${dur(d.meta.total_duration)}` : ""}
                        </dd>
                        <dt>画幅</dt>
                        <dd>{d.meta?.aspect_ratio ?? "—"}</dd>
                        {d.meta?.paywall_episode ? (
                            <>
                                <dt>付费卡点</dt>
                                <dd>第 {d.meta.paywall_episode} 集起</dd>
                            </>
                        ) : null}
                        {d.variant?.derived_from ? (
                            <>
                                <dt>改编自</dt>
                                <dd className="remake-mono">{d.variant.derived_from.drama_id}</dd>
                            </>
                        ) : null}
                    </dl>
                </section>
                <section className="remake-panel">
                    <h3>世界观</h3>
                    <dl className="remake-kv">
                        <dt>年代</dt>
                        <dd>{d.setting?.era || "—"}</dd>
                        <dt>城市</dt>
                        <dd>{d.setting?.city || "—"}</dd>
                        <dt>阶层</dt>
                        <dd>{d.setting?.social_class || "—"}</dd>
                        <dt>行业</dt>
                        <dd>{d.setting?.industry || "—"}</dd>
                    </dl>
                    <h3>视觉风格</h3>
                    <dl className="remake-kv">
                        <dt>色调</dt>
                        <dd>{d.visual_style?.color || "—"}</dd>
                        <dt>光线</dt>
                        <dd>{d.visual_style?.lighting || "—"}</dd>
                        <dt>构图</dt>
                        <dd>{d.visual_style?.composition || "—"}</dd>
                    </dl>
                    {d.arcs?.length ? (
                        <>
                            <h3>大段落</h3>
                            {d.arcs.map((a: any, i: number) => (
                                <div key={i}>
                                    <b>{a.name}</b>{" "}
                                    <Tag>
                                        第 {a.from_episode}–{a.to_episode} {word}
                                    </Tag>
                                    <div className="remake-small remake-muted">{a.summary}</div>
                                </div>
                            ))}
                        </>
                    ) : null}
                </section>
            </div>

            <section>
                <div className="remake-panel-head" style={{ marginBottom: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 16 }}>角色</h2>
                    <span className="remake-muted remake-small">
                        {d.characters?.length ?? 0} 个
                        {page.p.input_mode !== "none" ? (
                            <>
                                {" · "}
                                <Link className="remake-link" to={`/remake/${pid}?tab=characters`}>
                                    角色表（改名字、别称，补登记）
                                </Link>
                            </>
                        ) : null}
                    </span>
                </div>
                <div className="remake-cards">
                    {(d.characters ?? []).map((c: any) => (
                        <CharCard key={c.id} pid={pid} c={c} img={page.char_images?.[c.id]} rc={page.refs?.chars?.[c.id]} episodes={page.refs?.episodes ?? []} open={page.open_ref === c.id} word={word} />
                    ))}
                </div>
            </section>

            {page.graph ? (
                <section className="remake-panel">
                    <div className="remake-panel-head">
                        <h2>关系</h2>
                        <span className="remake-muted remake-small">虚线 = 隐藏关系</span>
                    </div>
                    <svg viewBox={`0 0 ${page.graph.w} ${page.graph.h}`} role="img" aria-label="人物关系图" style={{ width: "100%", maxHeight: 520 }}>
                        {page.graph.edges.map((e: any, i: number) => (
                            <line key={i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke="currentColor" strokeOpacity={0.35} strokeDasharray={e.secret ? "5 4" : undefined} />
                        ))}
                        {page.graph.edges.map((e: any, i: number) => (
                            <text key={`t${i}`} x={e.mx} y={e.my + 4} textAnchor="middle" fontSize={11} fill="currentColor" opacity={0.7}>
                                {e.type}
                            </text>
                        ))}
                        {page.graph.nodes.map((n: any, i: number) => (
                            <g key={i} transform={`translate(${n.x},${n.y})`}>
                                <circle r={30} fill={n.role === "lead" ? "var(--color-primary, #6366f1)" : n.role === "antagonist" ? "var(--color-danger, #dc2626)" : "var(--surface-card, #fff)"} stroke="currentColor" strokeOpacity={0.4} />
                                <text textAnchor="middle" dy={4.5} fontSize={12} fill={n.role === "lead" || n.role === "antagonist" ? "#fff" : "currentColor"}>
                                    {n.name.length > 5 ? `${n.name.slice(0, 4)}…` : n.name}
                                </text>
                            </g>
                        ))}
                    </svg>
                    <div className="remake-table-wrap">
                        <table className="remake-table">
                            <thead>
                                <tr>
                                    <th>关系</th>
                                    <th>双方</th>
                                    <th>称谓</th>
                                    <th className="remake-hide-sm">变化</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(d.relationships ?? []).map((r: any, i: number) => (
                                    <tr key={i}>
                                        <td>
                                            {r.type}
                                            {r.is_secret ? <Pill tone="accent">隐藏</Pill> : null}
                                            <div className="remake-xs remake-muted">{r.description}</div>
                                        </td>
                                        <td style={{ whiteSpace: "nowrap" }}>
                                            {names[r.a] ?? r.a} — {names[r.b] ?? r.b}
                                        </td>
                                        <td>
                                            {r.address_terms?.a_calls_b ? <div>{`${names[r.a] ?? r.a}叫「${r.address_terms.a_calls_b}」`}</div> : null}
                                            {r.address_terms?.b_calls_a ? <div>{`${names[r.b] ?? r.b}叫「${r.address_terms.b_calls_a}」`}</div> : null}
                                        </td>
                                        <td className="remake-hide-sm">
                                            {(r.timeline ?? []).map((t: any, j: number) => (
                                                <div key={j}>
                                                    <Tag>
                                                        第 {t.episode} {word}
                                                    </Tag>
                                                    {t.state}
                                                </div>
                                            ))}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            ) : null}

            <div className="remake-grid-two">
                <section className="remake-panel">
                    <div className="remake-panel-head">
                        <h2>秘密</h2>
                        <span className="remake-muted remake-small">信息差时间线</span>
                    </div>
                    {d.secrets?.length ? (
                        d.secrets.map((s: any) => (
                            <div key={s.id}>
                                <div>
                                    <b>{s.truth}</b> <Tag>{s.id}</Tag>
                                </div>
                                <div className="remake-small remake-muted">
                                    观众{s.audience_knows_from ? `从第 ${s.audience_knows_from} ${word}` : ""}知道 · {s.reveal ? <>揭露：{where(s.reveal)}</> : "尚未揭露"}
                                </div>
                                {(s.known_by ?? []).map((k: any, j: number) => (
                                    <div className="remake-small" key={j}>
                                        <Tag>
                                            第 {k.from_episode} {word}
                                        </Tag>
                                        {names[k.character_id] ?? k.character_id}
                                        {k.how ? `：${k.how}` : ""}
                                    </div>
                                ))}
                            </div>
                        ))
                    ) : (
                        <p className="remake-muted">没有秘密。</p>
                    )}
                </section>
                <section className="remake-panel">
                    <h2>伏笔与剧情线</h2>
                    {d.plot_threads?.length ? (
                        d.plot_threads.map((t: any, i: number) => (
                            <div key={i}>
                                <div className="remake-row">
                                    <Tag>{label(t.type, "ThreadType")}</Tag>
                                    <b>{t.description}</b>
                                </div>
                                <div className="remake-grid-two" style={{ gap: 8, marginTop: 6 }}>
                                    <div className="remake-small">
                                        <b>埋下</b>
                                        {t.setups?.length ? t.setups.map((s: any, j: number) => <div key={j}>{where(s)}</div>) : <div className="remake-faint">—</div>}
                                    </div>
                                    <div className="remake-small">
                                        <b>回收</b>
                                        {t.payoffs?.length ? t.payoffs.map((s: any, j: number) => <div key={j}>{where(s)}</div>) : <div className="remake-faint">尚未回收</div>}
                                    </div>
                                </div>
                            </div>
                        ))
                    ) : (
                        <p className="remake-muted">没有剧情线。</p>
                    )}
                </section>
            </div>

            <div className="remake-grid-two">
                <section className="remake-panel">
                    <div className="remake-panel-head">
                        <h3>场景</h3>
                        <span className="remake-muted remake-small">{d.locations?.length ?? 0} 个</span>
                    </div>
                    <table className="remake-table">
                        <tbody>
                            {(d.locations ?? []).map((l: any) => (
                                <tr key={l.id}>
                                    <td style={{ whiteSpace: "nowrap" }}>
                                        <b>{l.name}</b>
                                        <div className="remake-xs remake-muted">
                                            {l.id} · {label(l.int_ext, "InteriorExterior")}
                                            {(l.times_of_day ?? []).map((t: string) => ` · ${label(t, "TimeOfDay")}`)}
                                        </div>
                                    </td>
                                    <td>
                                        {l.description}
                                        {l.used_in?.length ? (
                                            <div className="remake-xs remake-faint">
                                                出现在第 {l.used_in.join("、")} {word}
                                            </div>
                                        ) : null}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
                <section className="remake-panel">
                    <div className="remake-panel-head">
                        <h3>道具</h3>
                        <span className="remake-muted remake-small">{d.props?.length ?? 0} 个</span>
                    </div>
                    <table className="remake-table">
                        <tbody>
                            {(d.props ?? []).map((pr: any) => (
                                <tr key={pr.id}>
                                    <td style={{ whiteSpace: "nowrap" }}>
                                        <b>{pr.name}</b>
                                        <div className="remake-xs remake-muted">{pr.id}</div>
                                    </td>
                                    <td>
                                        {pr.description}
                                        {pr.significance ? <div className="remake-xs remake-link">{pr.significance}</div> : null}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            </div>
        </div>
    );
}

function Completeness({ pid, cp, word }: { pid: string; cp: any; word: string }) {
    const sk = cp.skeleton ?? {};
    const join = (xs: any[] | undefined, f: (x: any) => string) => (xs?.length ? xs.map(f).join(" · ") : "—");
    const stats: Array<[string, React.ReactNode, string]> = [
        ["分集解析", `${cp.detailed} / ${cp.count} ${word}`, cp.detailed_pct !== null && cp.detailed_pct !== undefined ? `按时长 ${cp.detailed_pct}%` : "时长未知"],
        ["台词", `${cp.lines} 句`, `归了场次 ${cp.scene_lines} · 有人发声 ${cp.spoken}`],
        ["说话人认出率", cp.known_pct !== null && cp.known_pct !== undefined ? `${cp.known_pct}%` : "—", `${cp.known}/${cp.spoken} 句认出了是谁；这是认出率，不是准确率`],
        ["角色", `${cp.characters} 个`, join(cp.roles, (r) => `${r.label} ${r.n}`)],
        ["关系 · 秘密", `${cp.relationships} 条 · ${cp.secrets} 条`, sk.status === "succeeded" ? "以骨架解析的为准" : "来自全片解析"],
        ["剧情线", `${cp.threads} 条`, join(cp.thread_types, (t) => `${t.label} ${t.n}`)],
        ["场景", `${cp.locations} 处`, `场次 ${cp.scenes} 场 · 大段落 ${cp.arcs} 段`],
        [
            "骨架解析",
            sk.status === "succeeded" ? "成功" : sk.status === "failed" ? "失败" : sk.status === "skipped" ? "没做（设置里关了）" : "没做",
            sk.checks?.length ? `证据核对：${sk.checks.map((c: any) => `${c.label} ${c.ok}/${c.total}`).join(" · ")}` : sk.status === "failed" ? "关系、秘密等用的是全片解析自己的" : sk.status === "none" ? "采纳的全片解析是旧运行，没有骨架解析" : "",
        ],
    ];
    const lowRows: any[] = cp.low_rows ?? [];
    const zero = <span className="remake-faint">0</span>;
    return (
        <section className="remake-panel">
            <div className="remake-panel-head">
                <h2>完整度</h2>
                <span className="remake-xs remake-muted">数据覆盖到哪、认出了多少，不是准确率；人工复审先看下面的低置信条目</span>
            </div>
            <div className="remake-cards" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
                {stats.map(([k, v, note]) => (
                    <div key={k} className="remake-panel" style={{ padding: 12, gap: 4 }}>
                        <span className="remake-xs remake-muted">{k}</span>
                        <b style={{ fontSize: 18 }}>{v}</b>
                        <span className="remake-xs remake-muted">{note}</span>
                    </div>
                ))}
            </div>
            <div className="remake-small remake-muted">
                说话人怎么定的：{join(cp.methods, (m) => `${m.label} ${m.n}${m.pct !== null && m.pct !== undefined ? `（${m.pct}%）` : ""}`)}
                {cp.tiers?.length ? (
                    <div>置信度：{cp.tiers.map((t: any) => `${t.label} ${t.n} 句`).join(" · ")}（人工、分集解析、名字逐字、对照表算高；错一个字、服装外貌算中；认不出、和提示里的名字对不上、提示只是泛称、合并校对低置信并入算低）</div>
                ) : null}
            </div>
            {lowRows.length || cp.decisions_drama ? (
                <details open={lowRows.length <= 12}>
                    <summary className="remake-small" style={{ cursor: "pointer" }}>
                        低置信条目按{word}列出（{lowRows.length} {word}
                        {cp.decisions_drama ? `，另有全剧、跨多${word}的系统判断 ${cp.decisions_drama} 条` : ""}）
                    </summary>
                    <div className="remake-table-wrap" style={{ marginTop: 8 }}>
                        <table className="remake-table">
                            <thead>
                                <tr>
                                    <th>{word}</th>
                                    <th className="is-right">说话人低</th>
                                    <th className="is-right">说话人中</th>
                                    {cp.has_conf ? <th className="is-right remake-hide-sm">看不清的字</th> : null}
                                    <th className="is-right">系统判断低置信</th>
                                </tr>
                            </thead>
                            <tbody>
                                {lowRows.map((r) => (
                                    <tr key={r.n}>
                                        <td>
                                            <Link className="remake-link" to={`/remake/${pid}/units/${r.n}`}>
                                                第 {r.n} {word}
                                            </Link>
                                        </td>
                                        <td className="is-right">
                                            {r.low ? (
                                                <Link className="remake-link" to={`/remake/${pid}/units/${r.n}/review?show=low`}>
                                                    {r.low}
                                                </Link>
                                            ) : (
                                                zero
                                            )}
                                        </td>
                                        <td className="is-right">
                                            {r.mid ? (
                                                <Link className="remake-link" to={`/remake/${pid}/units/${r.n}/review?show=midlow`}>
                                                    {r.mid}
                                                </Link>
                                            ) : (
                                                zero
                                            )}
                                        </td>
                                        {cp.has_conf ? (
                                            <td className="is-right remake-hide-sm">
                                                {r.ocr_low ? (
                                                    <Link className="remake-link" to={`/remake/${pid}/units/${r.n}/review`}>
                                                        {r.ocr_low}
                                                    </Link>
                                                ) : (
                                                    zero
                                                )}
                                            </td>
                                        ) : null}
                                        <td className="is-right">
                                            {r.decisions ? (
                                                <Link className="remake-link" to={`/remake/${pid}?tab=decisions#${r.anchor}`}>
                                                    {r.decisions}
                                                </Link>
                                            ) : (
                                                zero
                                            )}
                                        </td>
                                    </tr>
                                ))}
                                {cp.decisions_drama ? (
                                    <tr>
                                        <td>全剧、跨多{word}</td>
                                        <td className="is-right remake-faint">—</td>
                                        <td className="is-right remake-faint">—</td>
                                        {cp.has_conf ? <td className="is-right remake-faint remake-hide-sm">—</td> : null}
                                        <td className="is-right">
                                            <Link className="remake-link" to={`/remake/${pid}?tab=decisions${cp.decisions_anchor ? `#${cp.decisions_anchor}` : ""}`}>
                                                {cp.decisions_drama}
                                            </Link>
                                        </td>
                                    </tr>
                                ) : null}
                            </tbody>
                        </table>
                    </div>
                </details>
            ) : (
                <p className="remake-small remake-muted">没有低置信的条目。</p>
            )}
        </section>
    );
}

function CharCard({ pid, c, img, rc, episodes, open, word }: { pid: string; c: any; img?: string; rc?: any; episodes: number[]; open: boolean; word: string }) {
    const label = useLabel();
    const { run, pending } = useRemakeAction();
    const ref0 = c.ref_images?.[0];
    const [ep, setEp] = useState<number | undefined>(rc?.manual?.episode ?? ref0?.episode ?? c.first_episode ?? episodes[0]);
    const [t, setT] = useState("");
    return (
        <div className="remake-card" id={`char-${c.id}`} style={{ cursor: "default" }}>
            <div className="remake-row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                <div style={{ width: 56, height: 56, flex: "none", borderRadius: 10, overflow: "hidden", background: "var(--surface-subtle, #eee)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
                    {img ? <img src={img} alt={c.name} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : c.name.slice(0, 1)}
                </div>
                <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: 15 }}>
                        {c.name}{" "}
                        <Pill tone={c.role_type === "lead" ? "accent" : c.role_type === "antagonist" ? "danger" : "neutral"}>
                            {label(c.role_type, "RoleType")}
                            {c.group_size ? ` · ${c.group_size} 人` : ""}
                        </Pill>
                    </h3>
                    <div className="remake-xs remake-muted">
                        {c.id}
                        {c.aliases?.length ? ` · ${c.aliases.join("、")}` : ""}
                        {c.age_range ? ` · ${label(c.gender, "Gender")} ${c.age_range}` : ""}
                    </div>
                    {c.descriptors?.length ? (
                        <div className="remake-xs remake-faint" title="描述：关系、身份、外貌，不是名字">
                            {c.descriptors.join("、")}
                        </div>
                    ) : null}
                </div>
            </div>
            {(c.identities ?? []).map((i: any, k: number) => (
                <div key={k} className="remake-small">
                    <Pill tone={i.is_hidden ? "accent" : "neutral"}>{i.is_hidden ? "暗" : "明"}</Pill>
                    {i.label}
                </div>
            ))}
            {c.appearance?.signature_features?.length ? (
                <ul className="remake-small" style={{ margin: 0, paddingLeft: 18 }}>
                    {c.appearance.signature_features.map((f: string, k: number) => (
                        <li key={k}>{f}</li>
                    ))}
                </ul>
            ) : null}
            {c.personality || c.goal ? (
                <p className="remake-small remake-muted" style={{ margin: 0 }}>
                    {[c.personality, c.goal].filter(Boolean).join("；")}
                </p>
            ) : null}
            {c.source_ref ? <p className="remake-xs remake-faint">对应原版 {c.source_ref}</p> : null}
            {rc ? (
                <details open={open}>
                    <summary className="remake-small remake-muted" style={{ cursor: "pointer" }}>
                        <ImageIcon size={13} /> 换图
                        {rc.manual ? <Pill tone="accent">人工选定</Pill> : ref0?.episode ? <span className="remake-xs remake-faint">{` 第 ${ref0.episode} ${word} ${tc(ref0.time)}`}</span> : null}
                    </summary>
                    <p className="remake-xs remake-muted">点一张就换成它（参考图给人看，认得出是谁就行）；也可以填第几{word}、第几秒，从原片现截一张。</p>
                    <div className="remake-row" style={{ alignItems: "flex-start" }}>
                        {(rc.candidates ?? []).map((x: any) => (
                            <button
                                key={x.file}
                                type="button"
                                disabled={x.on || pending}
                                onClick={() => void run(`/p/${pid}/refs/${c.id}/pick`, { file: x.file })}
                                title={x.on ? "正在用这张" : "用这张"}
                                style={{ border: x.on ? "2px solid var(--color-primary, #6366f1)" : "1px solid var(--border-subtle, #ddd)", borderRadius: 8, padding: 2, background: "none", cursor: x.on ? "default" : "pointer", width: 84 }}
                            >
                                <img src={x.url} alt={`候选图 ${x.k}`} loading="lazy" style={{ width: "100%", borderRadius: 6 }} />
                                <span className="remake-xs">{x.episode ? `第 ${x.episode} ${word} ${tc(x.local_t)}` : x.t !== null && x.t !== undefined ? `全片 ${tc(x.t)}` : `候选 ${x.k}`}</span>
                            </button>
                        ))}
                        {rc.captured && rc.manual_url ? (
                            <div style={{ width: 84 }}>
                                <img src={rc.manual_url} alt="人工截图" style={{ width: "100%", borderRadius: 6 }} />
                                <span className="remake-xs">{`第 ${rc.manual.episode} ${word} ${tc(rc.manual.t)}`}</span>
                            </div>
                        ) : null}
                    </div>
                    {!rc.candidates?.length ? <p className="remake-xs remake-faint">采纳的全片解析没有给这个角色截候选图，可以自己截一张。</p> : null}
                    <div className="remake-row" style={{ marginTop: 8 }}>
                        <Select size="small" value={ep} onChange={setEp} options={episodes.map((x) => ({ value: x, label: `第 ${x} ${word}` }))} style={{ width: 100 }} />
                        <Input size="small" value={t} onChange={(e) => setT(e.target.value)} placeholder="第几秒，如 12.5" style={{ width: 120 }} />
                        <Button size="small" icon={<ImageIcon size={12} />} disabled={!t.trim()} loading={pending} onClick={() => void run(`/p/${pid}/refs/${c.id}/capture`, { episode: ep, t })}>
                            截一张
                        </Button>
                    </div>
                    {rc.manual ? (
                        <div className="remake-row" style={{ marginTop: 8 }}>
                            <span className="remake-xs remake-muted">现在用的是人工{rc.captured ? "截的图" : "选的候选图"}。</span>
                            <Button size="small" type="text" onClick={() => void run(`/p/${pid}/refs/${c.id}/clear`)}>
                                清除人工选择
                            </Button>
                        </div>
                    ) : null}
                </details>
            ) : null}
        </div>
    );
}

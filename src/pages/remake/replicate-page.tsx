/** tumeiai: 视频复刻 · 忠实复刻（视频接口、准备脚本、证据、逐句映射、分段、审阅记录、成片）和中文原片核对。对应 drama 的 replicate.html、replicate_source_review.html。 */
import { useRef, useState, type ReactNode } from "react";
import { App, Button, Input, InputNumber } from "antd";
import { ListChecks } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";

import { Crumbs, Notice, Pill, money, remakeFile, useRemakeAction, useRemakePage } from "./remake-shared";
import "./remake.css";

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
    return (
        <div className="remake-table-wrap">
            <table className="remake-table">
                <thead>
                    <tr>
                        {head.map((h) => (
                            <th key={h}>{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r, i) => (
                        <tr key={i}>
                            {r.map((c, j) => (
                                <td key={j}>{c}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

const CONF: Record<string, string> = { high: "高", medium: "中", low: "低" };

export default function RemakeReplicatePage() {
    const { pid = "" } = useParams();
    const navigate = useNavigate();
    const { modal } = App.useApp();
    const page = useRemakePage(`/p/${pid}/replicate`);
    const { run, pending } = useRemakeAction();
    const [api, setApi] = useState<{ video_base_url?: string; video_model?: string; video_api_key: string }>({ video_api_key: "" });
    const [prep, setPrep] = useState<{ episode?: number; brief?: string }>({});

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
    const state = d.state ?? {};
    const source = state.source ?? {};
    const ad = state.adaptation ?? {};
    const segments: any[] = state.segments ?? [];
    const delivery = state.delivery ?? {};
    const s = d.s ?? {};
    const srcUrl: string | null = d.source_video_url;
    const off = Number(d.source_video_offset ?? 0);
    const sourceLines: Record<string, any> = Object.fromEntries((source.lines ?? []).map((l: any) => [l.id, l]));
    const episode = prep.episode ?? source.episode ?? 1;
    const brief = prep.brief ?? ad.brief ?? d.default_brief ?? "";

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: "忠实复刻" }]} />
            <PageHeader
                title="忠实复刻"
                description="从原片逐句、逐镜头核对，再对应到目标脚本与生成片段，保留人物关系和剧情顺序。"
                actions={
                    <>
                        <Button onClick={() => navigate(`/remake/${pid}/replicate/source-review`)}>核对中文原片分镜与台词</Button>
                        <Button icon={<ListChecks size={14} />} onClick={() => navigate(`/remake/${pid}?tab=jobs`)}>
                            查看任务
                        </Button>
                    </>
                }
            />
            {d.msg ? <Notice>{d.msg}</Notice> : null}
            {(d.errors ?? []).map((e: string, i: number) => (
                <Notice key={i} tone="danger">
                    {e}
                </Notice>
            ))}
            {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
            <Notice>先在核对页确认当前台词、人物与分镜，才可准备脚本和提交生成。现有离线配音仅支持英文，尚未接入情绪配音与逐字口型同步；原声回放用于核对，不代表这些生成能力已完成。</Notice>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <section className="remake-panel">
                    <h2>视频接口</h2>
                    <p className="remake-small remake-muted" style={{ margin: 0 }}>
                        视频生成使用这里单独保存的接口和 Key，提交生成后按平台规则计费。
                    </p>
                    <div className="remake-form-grid">
                        <label className="remake-field">
                            <span>服务根地址</span>
                            <Input value={api.video_base_url ?? s.video_base_url ?? ""} onChange={(e) => setApi({ ...api, video_base_url: e.target.value })} />
                        </label>
                        <label className="remake-field">
                            <span>视频模型</span>
                            <Input value={api.video_model ?? s.video_model ?? ""} maxLength={200} onChange={(e) => setApi({ ...api, video_model: e.target.value })} />
                        </label>
                        <label className="remake-field">
                            <span>视频 API Key</span>
                            <Input.Password value={api.video_api_key} autoComplete="off" placeholder={`留空表示不改（现在：${d.masked_video_key}）`} onChange={(e) => setApi({ ...api, video_api_key: e.target.value })} />
                        </label>
                    </div>
                    <div>
                        <Button
                            size="small"
                            loading={pending}
                            onClick={() => void run(`/p/${pid}/replicate/settings`, { video_base_url: api.video_base_url ?? s.video_base_url, video_model: api.video_model ?? s.video_model, video_api_key: api.video_api_key }, true)}
                        >
                            保存视频接口
                        </Button>
                    </div>
                </section>

                <section className="remake-panel">
                    <h2>准备复刻脚本</h2>
                    <p className="remake-small remake-muted" style={{ margin: 0 }}>
                        准备会调用已配置的文本模型，可能产生费用；视频生成需另行点击。原片缺少逐句、镜头或人物关系资料时会阻断后续生成。
                    </p>
                    <label className="remake-field" style={{ maxWidth: 200 }}>
                        <span>原片集号</span>
                        <InputNumber min={1} value={episode} onChange={(v) => setPrep({ ...prep, episode: Number(v) || 1 })} />
                    </label>
                    <label className="remake-field">
                        <span>目标语言与画面要求</span>
                        <Input.TextArea rows={3} maxLength={4000} value={brief} onChange={(e) => setPrep({ ...prep, brief: e.target.value })} />
                    </label>
                    <div>
                        <Button type="primary" loading={pending} onClick={() => void run(`/p/${pid}/replicate/prepare`, { episode, brief }, true)}>
                            准备复刻脚本
                        </Button>
                    </div>
                    <Notice tone="warning">来源完整性检查只核对引用、覆盖和资料是否变化，不代表故事事实准确；生成后的实片仍需人工审阅。</Notice>
                    {state.prepared ? (
                        <p className="remake-small remake-muted">
                            准备状态：{state.prepared.status}
                            {state.ready ? "，引用完整性与资料新鲜度检查通过" : ""}。
                        </p>
                    ) : null}
                </section>

                <section className="remake-panel">
                    <h2>原片对照与证据</h2>
                    {srcUrl ? <video controls preload="metadata" style={{ width: "100%", maxHeight: 480 }} src={srcUrl} /> : <p className="remake-small remake-muted">当前未找到可播放的原片文件。</p>}
                    {ad.observations?.length ? (
                        <Table
                            head={["source_ref", "原片时间", "判断字段与内容", "依据", "置信度"]}
                            rows={ad.observations.map((o: any) => [
                                <span className="remake-mono remake-xs">{o.source_ref}</span>,
                                srcUrl ? (
                                    <a className="remake-link" href={`${srcUrl.split("#")[0]}#t=${o.source_start + off},${o.source_end + off}`}>
                                        {o.source_start}–{o.source_end} 秒
                                    </a>
                                ) : (
                                    `${o.source_start}–${o.source_end} 秒`
                                ),
                                `${o.field}：${o.value}`,
                                o.evidence,
                                <Pill tone={o.confidence === "low" ? "warning" : "neutral"}>{CONF[o.confidence] ?? o.confidence}</Pill>,
                            ])}
                        />
                    ) : (
                        <p className="remake-small remake-muted">暂无单独记录的解析纠正证据，不能据此判断原片解析准确。</p>
                    )}
                </section>

                <section className="remake-panel">
                    <h2>逐句来源映射</h2>
                    {ad.lines?.length ? (
                        <Table
                            head={["source_ref", "原片时间", "原文", "目标台词", "目标说话人"]}
                            rows={ad.lines.map((l: any) => {
                                const o = sourceLines[l.source_ref];
                                return [
                                    <span className="remake-mono remake-xs">{l.source_ref || "缺失"}</span>,
                                    o && o.start !== null && o.end !== null ? `${o.start}–${o.end} 秒` : "待核对",
                                    o ? o.text : "未找到对应原句",
                                    l.text,
                                    <span className="remake-mono">{l.speaker || "缺失"}</span>,
                                ];
                            })}
                        />
                    ) : (
                        <p className="remake-small remake-muted">尚无逐句脚本。</p>
                    )}
                </section>

                <section className="remake-panel">
                    <h2>人物与关系映射</h2>
                    {ad.characters?.length ? (
                        <Table head={["角色 source_ref", "目标姓名", "外貌与声音"]} rows={ad.characters.map((c: any) => [<span className="remake-mono">{c.source_ref || "缺失"}</span>, c.name, `${c.appearance ?? ""} ${c.voice ?? ""}`])} />
                    ) : null}
                    {ad.relationships?.length ? <Table head={["关系 source_ref", "双方角色", "关系"]} rows={ad.relationships.map((r: any) => [<span className="remake-mono">{r.source_ref || "缺失"}</span>, `${r.a} → ${r.b}`, r.description])} /> : null}
                    {state.designs?.characters?.length ? (
                        <>
                            <h3>跨片段角色设定</h3>
                            <Table head={["角色 source_ref", "身份外观", "基础服装"]} rows={state.designs.characters.map((x: any) => [<span className="remake-mono">{x.source_ref}</span>, x.identity, x.base_clothing])} />
                        </>
                    ) : null}
                    {!ad.characters?.length && !ad.relationships?.length ? <p className="remake-small remake-muted">尚无人物与关系映射。</p> : null}
                </section>

                <section className="remake-panel">
                    <h2>分段覆盖</h2>
                    {segments.length ? (
                        <Table
                            head={["片段", "原片镜头", "原片台词", "计划时长", "实测时长", "状态"]}
                            rows={segments.map((g, i) => [
                                <span className="remake-mono">{g.id ?? i + 1}</span>,
                                <span className="remake-mono remake-xs">{(g.source_shot_refs ?? []).join(", ")}</span>,
                                <span className="remake-mono remake-xs">{(g.source_line_refs ?? []).join(", ")}</span>,
                                `${g.seconds} 秒`,
                                g.actual_seconds !== undefined ? `${g.actual_seconds} 秒` : "尚未生成",
                                g.status || "待生成",
                            ])}
                        />
                    ) : (
                        <p className="remake-small remake-muted">尚未形成分段计划。</p>
                    )}
                    <div>
                        <Button
                            type="primary"
                            disabled={!state.ready || !d.source_approved}
                            onClick={() =>
                                modal.confirm({
                                    title: "提交视频生成？",
                                    content: "将按已保存的视频接口和模型提交生成，平台会消耗额度或计费。",
                                    okText: "开始生成",
                                    cancelText: "取消",
                                    onOk: () => run(`/p/${pid}/replicate/generate`, {}, true),
                                })
                            }
                        >
                            提交视频生成（平台计费）
                        </Button>
                    </div>
                    {!state.ready ? <p className="remake-small remake-muted">完成准备、引用覆盖与资料新鲜度检查后才能生成。</p> : null}
                </section>

                <section className="remake-panel">
                    <h2>逐段实片审阅记录</h2>
                    {(d.reports ?? []).length ? (
                        d.reports.map((item: any) => {
                            const rep = item.report;
                            const r = item.run ?? {};
                            return (
                                <div key={item.segment_id} style={{ borderTop: "1px solid var(--border-subtle, var(--border))", paddingTop: 12 }}>
                                    <h3>{item.segment_id}</h3>
                                    <div className="remake-small remake-muted">
                                        检查调用：{r.status === "succeeded" ? "已完成，仍需人工核对" : r.status === "failed" ? "失败或未完成" : r.status || "未记录"}；结束原因：{r.finish_reason || rep?.finish_reason || "未记录"}
                                        {r.model ? `；模型：${r.model}` : ""}
                                        {r.cost_usd !== undefined && r.cost_usd !== null ? `；参考费用 ${money(r.cost_usd)}` : ""}
                                    </div>
                                    {r.error ? <Notice tone="danger">{r.error}</Notice> : null}
                                    {rep ? (
                                        <>
                                            <p className="remake-small">
                                                <b>实际观察：</b>
                                                {rep.observed_actions || "未记录"}
                                            </p>
                                            <p className="remake-small">
                                                <b>实际片尾：</b>
                                                {rep.observed_ending || "未记录"}
                                            </p>
                                            {rep.findings?.length ? (
                                                <Table
                                                    head={["问题级别", "source_ref", "原片事实", "实际片段观察"]}
                                                    rows={rep.findings.map((f: any) => [
                                                        <Pill tone={f.severity === "blocking" ? "danger" : "warning"}>{f.severity === "blocking" ? "阻断问题" : f.severity === "minor" ? "细节问题" : f.severity}</Pill>,
                                                        <span className="remake-mono remake-xs">{(f.source_refs ?? []).join(", ")}</span>,
                                                        f.source_fact,
                                                        f.observed,
                                                    ])}
                                                />
                                            ) : (
                                                <p className="remake-small remake-muted">报告未列出发现的问题；这不代表忠实度已验收，仍需对照实片。</p>
                                            )}
                                        </>
                                    ) : (
                                        <p className="remake-small remake-muted">本次检查没有完整的观察报告。</p>
                                    )}
                                </div>
                            );
                        })
                    ) : (
                        <p className="remake-small remake-muted">暂无逐段实片审阅记录。</p>
                    )}
                </section>

                <section className="remake-panel">
                    <h2>复刻成片</h2>
                    {delivery.status === "blocked" ? (
                        <Notice tone="danger">
                            <b>交付已阻断</b>：{delivery.note || "当前产物未满足交付条件。"}
                        </Notice>
                    ) : delivery.status === "verified" ? (
                        <Notice tone="success">已记录实片复核结果，请结合原片和实际生成内容查看。</Notice>
                    ) : delivery.video || delivery.status === "needs_review" ? (
                        <Notice tone="warning">
                            <b>待人工实片审阅，尚未验收</b>。生成、拼接或解码成功只证明产物存在，不能证明忠实复刻。
                        </Notice>
                    ) : null}
                    {delivery.video ? <video controls preload="metadata" style={{ width: "100%", maxHeight: 640 }} src={remakeFile(`/p/${pid}/replicate/video`)} /> : <p className="remake-small remake-muted">尚无成片。</p>}
                </section>
            </div>
        </WorkspacePage>
    );
}

export function RemakeSourceReviewPage() {
    const { pid = "" } = useParams();
    const page = useRemakePage(`/p/${pid}/replicate/source-review`);
    const { run, pending } = useRemakeAction();
    const player = useRef<HTMLVideoElement>(null);
    const [label, setLabel] = useState("点击任意镜头或台词的「原片回放」，核对实际动作、中文声音与口型。");
    const play = (start: number, end: number, what: string) => {
        const v = player.current;
        if (!v) return;
        v.currentTime = Number(start);
        setLabel(`${what} · 播放原片原声；到当前窗口末尾自动暂停`);
        v.ontimeupdate = () => {
            if (v.currentTime >= Number(end)) {
                v.pause();
                v.ontimeupdate = null;
            }
        };
        void v.play().catch(() => setLabel("请点击播放器的播放按钮"));
    };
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
    const rv = d.review ?? {};
    return (
        <WorkspacePage>
            <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: "忠实复刻", to: `/remake/${pid}/replicate` }, { label: "中文原片核对" }]} />
            <PageHeader title="先核对故事，再生成" description={`${rv.status ?? ""} · ${rv.shots?.length ?? 0} 镜 · ${rv.lines?.length ?? 0} 句 · 原片原声`} />
            {rv.notice ? <Notice>{rv.notice}</Notice> : null}
            {d.msg ? <Notice>{d.msg}</Notice> : null}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <section className="remake-panel">
                    <h2>项目解析确认</h2>
                    <p style={{ margin: 0 }}>本页实时读取当前项目解析。修改台词、说话人、分镜或原片后需要重新确认。</p>
                    <div className="remake-row">
                        <Link to={`/remake/${pid}/units/${d.episode}`}>
                            <Button size="small">进入项目解析与台词编辑</Button>
                        </Link>
                        {rv.approved ? (
                            <span className="remake-small">当前解析已确认。确认不会自动生成视频。</span>
                        ) : (
                            <Button type="primary" size="small" loading={pending} onClick={() => void run(`/p/${pid}/replicate/source-review/approve`, { fingerprint: rv.fingerprint, episode: d.episode }, true)}>
                                我已核对，确认当前分镜与中文台词
                            </Button>
                        )}
                    </div>
                </section>
                <section className="remake-panel" style={{ position: "sticky", top: 0, zIndex: 3 }}>
                    <video ref={player} controls preload="metadata" style={{ width: "100%", maxHeight: "38vh", background: "#111" }} src={d.source_video_url} />
                    <div className="remake-small remake-muted">{label}</div>
                </section>
                <section className="remake-panel">
                    <h2>核对结论与存疑点</h2>
                    <p style={{ margin: 0 }}>{rv.summary}</p>
                    {(rv.issues ?? []).map((it: any, i: number) => (
                        <Notice key={i}>
                            <b>{it.title}</b>
                            <div>{it.detail}</div>
                        </Notice>
                    ))}
                    <h3>人物对照</h3>
                    {(rv.characters ?? []).map((c: any) => (
                        <p key={c.id} className="remake-small" style={{ margin: 0 }}>
                            {c.id} · {c.name}：{c.note}
                        </p>
                    ))}
                    {rv.requirements ? <p>{rv.requirements}</p> : null}
                </section>
                <section className="remake-panel">
                    <h2>逐镜核对</h2>
                    {(rv.shots ?? []).map((sh: any, i: number) => (
                        <article key={sh.id} style={{ borderTop: "1px solid var(--border-subtle, var(--border))", paddingTop: 12 }}>
                            <h3>
                                {String(i + 1).padStart(2, "0")} · {sh.time}
                            </h3>
                            <Button size="small" onClick={() => play(sh.start, sh.end, `第${i + 1}镜`)}>
                                原片回放
                            </Button>
                            <p>{sh.description}</p>
                            {sh.note ? <p style={{ color: "var(--color-warning, #d97706)" }}>核对：{sh.note}</p> : null}
                            <p className="remake-small remake-muted">涉及台词：{(sh.line_labels ?? []).join("、") || "无已转写台词"}</p>
                        </article>
                    ))}
                </section>
                <section className="remake-panel">
                    <h2>逐句中文台词、说话人与语气</h2>
                    {(rv.lines ?? []).map((l: any) => (
                        <article key={l.label} style={{ borderTop: "1px solid var(--border-subtle, var(--border))", paddingTop: 12 }}>
                            <h3>
                                {l.label} · {l.time} · {l.speaker}
                            </h3>
                            <Button size="small" onClick={() => play(l.play_start, l.play_end, l.label)}>
                                原片原声
                            </Button>
                            <p style={{ fontSize: 18 }}>“{l.text}”</p>
                            <p className="remake-small">语气原标注：{l.delivery}</p>
                            {l.note ? <p style={{ color: "var(--color-warning, #d97706)" }}>{l.note}</p> : null}
                        </article>
                    ))}
                </section>
            </div>
        </WorkspacePage>
    );
}

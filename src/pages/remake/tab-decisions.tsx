/** tumeiai: 视频复刻 · 作品页「系统判断」：系统自己做的判断，带依据和置信度，可撤销。对应 drama 的 tab_decisions.html。 */
import { Button } from "antd";
import { Play, RefreshCw } from "lucide-react";
import { Link } from "react-router";

import { remakeRoute, type RemakeData } from "@/services/api/remake-fastai";

import { Pill, tc, unitWord, useRemakeAction, when } from "./remake-shared";

function Conf({ d }: { d: any }) {
    const title = typeof d.confidence === "number" ? `置信度 ${d.confidence.toFixed(2)}` : "模型没给、规则也没估";
    if (d.level === "high")
        return (
            <span title={title}>
                <Pill tone="success">高</Pill>
            </span>
        );
    if (d.level === "mid")
        return (
            <span title={title}>
                <Pill>中</Pill>
            </span>
        );
    if (d.level === "low")
        return (
            <span title={title}>
                <Pill tone="danger">低</Pill>
            </span>
        );
    return (
        <span className="remake-faint remake-small" title={title}>
            —
        </span>
    );
}

export function DecisionsTab({ pid, d: page }: { pid: string; d: RemakeData }) {
    const word = unitWord(page.p.form);
    const { run, pending } = useRemakeAction();
    const act = (key: string, action: string) => run(`/p/${pid}/decisions`, { key, action });
    if (!page.dc)
        return (
            <div className="remake-empty">
                <p>{page.dc_note}</p>
                {page.dc_rebuild ? (
                    <Button size="small" icon={<RefreshCw size={14} />} loading={pending} onClick={() => void run(`/p/${pid}/draft/rebuild`, { back: `/p/${pid}?tab=decisions` })}>
                        重建数据
                    </Button>
                ) : null}
            </div>
        );
    const groups: any[] = page.dc_groups ?? [];
    const by: Record<string, string> = page.dc_by ?? {};
    const empty = groups.filter((g) => !g.rows?.length).map((g) => g.label);
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section>
                <div className="remake-panel-head">
                    <h2 style={{ margin: 0, fontSize: 16 }}>系统判断</h2>
                    <span className="remake-muted remake-small">
                        {page.dc_total} 条{page.dc_reverted ? ` · 已撤销 ${page.dc_reverted}` : ""}
                        {page.dc_low ? ` · 低置信 ${page.dc_low}` : ""}
                    </span>
                </div>
                <p className="remake-small remake-muted">
                    合并重复角色、登记认不出的说话人、分开别称和描述、剧级结论取舍、补前情回顾，由系统按规则（或采纳的模型结论）自己判断，每条都留下依据和置信度。这里只是查看和撤销的入口，<b>不是待办</b>
                    ：觉得哪条不对就撤销。撤销后这条不生效，重建数据也不再自动生成；恢复就回到系统自己判断。人工改过、锁定的内容永远优先。低置信的条目标成浅黄色，审阅时先看它们。「需要核对」不是判断，是提醒人去看的地方，不改数据；看过点「已核对」，就不再算低置信。
                </p>
                {empty.length ? <p className="remake-xs remake-faint">这次重建没有这几类判断：{empty.join("、")}。</p> : null}
            </section>
            {groups
                .filter((g) => g.rows?.length)
                .map((g) => (
                    <section className="remake-panel" key={g.label}>
                        <div className="remake-panel-head">
                            <h3>
                                {g.label} <span className="remake-muted remake-small">{g.rows.length} 条</span>
                            </h3>
                            {g.priority ? <span className="remake-xs remake-muted">{g.priority}</span> : null}
                        </div>
                        <div className="remake-table-wrap">
                            <table className="remake-table">
                                <thead>
                                    <tr>
                                        <th>判断和依据</th>
                                        <th>置信度</th>
                                        <th className="remake-hide-sm">来源</th>
                                        <th />
                                    </tr>
                                </thead>
                                <tbody>
                                    {g.rows.map((x: any) => (
                                        <tr key={x.key} id={x.anchor} style={x.level === "low" && !x.reverted ? { background: "color-mix(in srgb, var(--color-warning, #d97706) 10%, transparent)" } : undefined}>
                                            <td>
                                                <div className={x.reverted ? "remake-muted" : undefined} style={x.reverted && !x.check ? { textDecoration: "line-through" } : undefined}>
                                                    {x.summary}
                                                </div>
                                                {x.episodes?.length ? (
                                                    <div className="remake-xs remake-muted">
                                                        第{" "}
                                                        {x.episodes.map((e: number, i: number) => (
                                                            <span key={e}>
                                                                <Link className="remake-link" to={`/remake/${pid}/units/${e}/review`}>
                                                                    {e}
                                                                </Link>
                                                                {i < x.episodes.length - 1 ? "、" : ""}
                                                            </span>
                                                        ))}{" "}
                                                        {word}
                                                    </div>
                                                ) : null}
                                                {x.lines?.length ? (
                                                    <div className="remake-row" style={{ margin: "6px 0 2px" }}>
                                                        {x.lines.map((l: any) => (
                                                            <Link key={l.id} to={remakeRoute(l.url.split("#")[0]) + (l.url.includes("#") ? `#${l.url.split("#")[1]}` : "")}>
                                                                <Button size="small" icon={<Play size={12} />}>
                                                                    第 {l.episode} {word} {tc(l.start)}「{l.text.length > 16 ? `${l.text.slice(0, 16)}…` : l.text}」
                                                                </Button>
                                                            </Link>
                                                        ))}
                                                    </div>
                                                ) : null}
                                                {(x.evidence ?? []).map((e: string, i: number) => (
                                                    <div key={i} className="remake-xs remake-muted">
                                                        · {e}
                                                    </div>
                                                ))}
                                                <div className="remake-mono remake-xs remake-faint">{x.key}</div>
                                            </td>
                                            <td>
                                                <Conf d={x} />
                                            </td>
                                            <td className="remake-small remake-hide-sm" style={{ whiteSpace: "nowrap" }}>
                                                {by[x.by] ?? x.by}
                                                {x.source ? <div className="remake-mono remake-xs remake-faint">{x.source}</div> : null}
                                            </td>
                                            <td className="is-right" style={{ whiteSpace: "nowrap" }}>
                                                {x.check ? (
                                                    x.reverted ? (
                                                        <span className="remake-row" style={{ justifyContent: "flex-end" }}>
                                                            <Pill tone="success">已核对</Pill>
                                                            <Button size="small" type="text" onClick={() => void act(x.key, "restore")}>
                                                                取消核对
                                                            </Button>
                                                        </span>
                                                    ) : (
                                                        <Button size="small" onClick={() => void act(x.key, "revert")}>
                                                            已核对
                                                        </Button>
                                                    )
                                                ) : x.reverted ? (
                                                    <span className="remake-row" style={{ justifyContent: "flex-end" }}>
                                                        <Pill>已撤销</Pill>
                                                        <Button size="small" onClick={() => void act(x.key, "restore")}>
                                                            恢复
                                                        </Button>
                                                    </span>
                                                ) : (
                                                    <Button size="small" type="text" onClick={() => void act(x.key, "revert")}>
                                                        撤销
                                                    </Button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                ))}
            {page.dc_orphans?.length ? (
                <section className="remake-panel">
                    <div className="remake-panel-head">
                        <h3>撤销记录里还有、这次没再出现的判断</h3>
                        <span className="remake-xs remake-muted">重跑以后模型、规则不再这么判断了，或是人工加的别称先记下的撤销；撤销记录留着不影响现在的数据</span>
                    </div>
                    <table className="remake-table">
                        <tbody>
                            {page.dc_orphans.map((x: any) => (
                                <tr key={x.key} id={x.anchor}>
                                    <td className="remake-mono remake-small">{x.key}</td>
                                    <td className="remake-small remake-hide-sm">{x.label}</td>
                                    <td className="remake-small remake-muted remake-hide-sm">{x.updated_at ? when(x.updated_at) : "—"}</td>
                                    <td className="is-right">
                                        <Button size="small" type="text" onClick={() => void act(x.key, "restore")}>
                                            清掉撤销记录
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            ) : null}
        </div>
    );
}

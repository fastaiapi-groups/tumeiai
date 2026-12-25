/** tumeiai: 视频复刻 · 运行记录：分集解析某一集的运行（/units/:n/runs），全片解析、合并校对的运行（/runs?stage=）。对应 drama 的 runs.html、stage_runs.html。 */
import { Button, Segmented } from "antd";
import { Check, Film } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState, WorkspaceState } from "@/components/layout/workspace-state";

import { costText, Crumbs, Notice, Pill, money, shortModel, unitWord, useRemakeAction, useRemakeMeta, useRemakePage, when } from "./remake-shared";
import "./remake.css";

const STATUS_TONE: Record<string, string> = { queued: "neutral", running: "accent", succeeded: "success", failed: "danger", canceled: "warning" };

function params(r: any, skip: string[]) {
    return Object.entries(r.params ?? {})
        .filter(([k]) => !skip.includes(k))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
        .join(" ");
}

export default function RemakeRunsPage() {
    const { pid = "", n } = useParams();
    const [search, setSearch] = useSearchParams();
    const stage = search.get("stage") || "global";
    const unit = n !== undefined;
    const navigate = useNavigate();
    const meta = useRemakeMeta().data;
    const page = useRemakePage(unit ? `/p/${pid}/u/${n}/runs` : `/p/${pid}/runs`, unit ? undefined : { stage });
    const { run, pending } = useRemakeAction();

    if (page.isLoading)
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取运行记录" />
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
    const word = unitWord(p.form);
    const runs: any[] = d.runs ?? [];
    const old = new Set<string>(d.old_runs ?? []);
    const adopted = unit ? d.selected : d.current;
    const adopt = (run_id: string) => (unit ? run(`/p/${pid}/u/${n}/runs/adopt`, { run_id }, true) : run(`/p/${pid}/runs/adopt`, { stage, run_id }, true));

    return (
        <WorkspacePage>
            <Crumbs items={unit ? [{ label: p.title, to: `/remake/${pid}` }, { label: `第 ${n} ${word}`, to: `/remake/${pid}/units/${n}` }, { label: "运行记录" }] : [{ label: p.title, to: `/remake/${pid}` }, { label: `${d.stage_name}的运行` }]} />
            <PageHeader
                title={unit ? "运行记录" : `${d.stage_name}的运行`}
                description={
                    unit
                        ? `这一${word}每次分集解析的模型、提示词版本、参数和用量。数据用「已采纳」的那次；没指定时用最近一次成功的。可以先「预览」某一次的结果，觉得好再采纳，采纳后数据立刻重建。`
                        : `每次运行的模型、参数和提示词版本。数据用「已采纳」的那次；没指定时用最近一次成功的。改采纳后数据立刻重建${stage === "global" ? "；换了全片解析后数据里会提醒哪些集要重新分集解析" : ""}。`
                }
                actions={
                    unit ? undefined : (
                        <Segmented
                            value={stage}
                            onChange={(v) => setSearch({ stage: String(v) }, { replace: true })}
                            options={[
                                { value: "global", label: "全片解析" },
                                { value: "merge", label: "合并校对" },
                            ]}
                        />
                    )
                }
            />
            {d.msg ? <Notice>{d.msg}</Notice> : null}
            {!runs.length ? (
                <WorkspaceState title={unit ? `这一${word}还没有解析运行` : `还没有${d.stage_name}的运行`} description={unit ? "在作品页勾选后点「解析所选」。" : "在作品页「单元」里提交。"} />
            ) : (
                <div className="remake-table-wrap">
                    <table className="remake-table">
                        <thead>
                            <tr>
                                <th>时间</th>
                                <th>模型</th>
                                <th>提示词</th>
                                <th className="remake-hide-sm">参数</th>
                                {unit ? <th className="remake-hide-sm">输入 / 输出 token</th> : null}
                                {costText(0) ? <th>花费</th> : null}
                                <th className="remake-hide-sm">耗时</th>
                                <th>状态</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {runs.map((r) => {
                                const isOld = old.has(r.run_id);
                                return (
                                    <tr key={r.run_id}>
                                        <td style={{ whiteSpace: "nowrap" }}>
                                            {when(r.created_at)}
                                            <div className="remake-mono remake-xs remake-faint">{r.run_id}</div>
                                        </td>
                                        <td style={{ whiteSpace: "nowrap" }}>{shortModel(r.model)}</td>
                                        <td className="remake-mono remake-small" style={{ whiteSpace: "nowrap" }}>
                                            {r.prompt_version || "—"}
                                            {r.skeleton && ["succeeded", "failed"].includes(r.skeleton.status) ? (
                                                <div className="remake-xs" style={r.skeleton.status === "failed" ? { color: "var(--color-warning, #d97706)" } : { opacity: 0.6 }} title={r.skeleton.error ?? ""}>
                                                    + {r.skeleton.version}
                                                    {r.skeleton.status === "failed" ? " 失败" : ""}
                                                </div>
                                            ) : null}
                                        </td>
                                        <td className="remake-small remake-hide-sm" style={{ maxWidth: 260, wordBreak: "break-all" }}>
                                            {params(r, unit ? ["line_source", "global_run"] : ["line_source"])}
                                        </td>
                                        {unit ? (
                                            <td className="remake-small remake-hide-sm">
                                                {r.input_tokens?.toLocaleString() ?? "—"} / {r.output_tokens?.toLocaleString() ?? "—"}
                                            </td>
                                        ) : null}
                                        {costText(0) ? <td>{money(r.cost_usd)}</td> : null}
                                        <td className="remake-hide-sm">{typeof r.latency_s === "number" ? `${r.latency_s.toFixed(0)} 秒` : "—"}</td>
                                        <td style={{ whiteSpace: "nowrap" }}>
                                            {adopted === r.run_id ? (
                                                <>
                                                    <Pill tone="success">
                                                        <Check size={12} /> 已采纳
                                                    </Pill>
                                                    {d.pinned !== r.run_id ? <div className="remake-xs remake-muted">最近一次成功</div> : null}
                                                </>
                                            ) : (
                                                <Pill tone={STATUS_TONE[r.status]}>{meta?.job_status[r.status] ?? r.status}</Pill>
                                            )}
                                            {r.error ? (
                                                <div className="remake-xs" style={{ color: "var(--color-danger, #dc2626)", maxWidth: 240, whiteSpace: "normal" }}>
                                                    {String(r.error).slice(0, 120)}
                                                </div>
                                            ) : null}
                                            {r.status === "succeeded" && isOld ? (
                                                <div className="remake-xs" style={{ color: "var(--color-warning, #d97706)", maxWidth: 240, whiteSpace: "normal" }}>
                                                    旧运行：台词来自字幕 OCR，编号对不上抄写结果，不能再拼装、采纳
                                                </div>
                                            ) : r.status === "succeeded" && (unit || stage === "merge") && !r.params?.global_run ? (
                                                <div className="remake-xs" style={{ color: "var(--color-warning, #d97706)", maxWidth: 240, whiteSpace: "normal" }}>
                                                    旧运行：没记依据的全片解析，采纳后数据里有需复核项，建议重新{unit ? "分集解析" : "合并校对"}
                                                </div>
                                            ) : null}
                                        </td>
                                        <td className="is-right" style={{ whiteSpace: "nowrap" }}>
                                            {unit ? (
                                                r.status === "succeeded" && !isOld ? (
                                                    <span className="remake-row" style={{ justifyContent: "flex-end" }}>
                                                        <Button size="small" type="text" icon={<Film size={12} />} onClick={() => navigate(`/remake/${pid}/units/${n}?run=${r.run_id}`)}>
                                                            预览
                                                        </Button>
                                                        {d.selected !== r.run_id && d.can_edit ? (
                                                            <Button size="small" type="primary" loading={pending} onClick={() => void adopt(r.run_id)}>
                                                                采纳这次
                                                            </Button>
                                                        ) : null}
                                                    </span>
                                                ) : null
                                            ) : r.status === "succeeded" && d.pinned !== r.run_id && !isOld ? (
                                                <Button size="small" type="primary" loading={pending} onClick={() => void adopt(r.run_id)}>
                                                    采纳这次
                                                </Button>
                                            ) : d.pinned === r.run_id ? (
                                                <Button size="small" type="text" title="以后自动用最近一次成功的运行" onClick={() => void adopt("")}>
                                                    取消指定
                                                </Button>
                                            ) : null}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </WorkspacePage>
    );
}

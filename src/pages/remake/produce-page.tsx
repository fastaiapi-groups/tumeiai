/** tumeiai: 视频复刻 · 按分镜生成视频（连续镜头合成 ≤15 秒的段 → 每集成片 → 整部成片）。对应 drama 的 produce.html。 */
import { useState } from "react";
import { Button, Checkbox } from "antd";
import { Download, ListChecks, Upload } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";
import { ModelPicker } from "@/components/model-picker";
import { decodeChannelModel, encodeChannelModel } from "@/stores/config-model-options";
import { useEffectiveConfig } from "@/stores/use-config-store";

import { Crumbs, Notice, Pill, remakeFile, useRemakeAction, useRemakePage } from "./remake-shared";
import "./remake.css";

export default function RemakeProducePage() {
    const { pid = "" } = useParams();
    const navigate = useNavigate();
    const page = useRemakePage(`/p/${pid}/produce`, undefined, { poll: (d) => !!d?.active?.length });
    const config = useEffectiveConfig();
    const { run, pending } = useRemakeAction();
    const [picked, setPicked] = useState<number[]>([]);
    const [model, setModel] = useState<string | undefined>();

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
    const s = d.s ?? {};
    const st = d.status ?? {};
    const urls: Record<string, string> = d.urls ?? {};
    const active = !!d.active?.length;
    const direct = !!s.produce_direct_api;
    const value = model ?? (s.produce_model ? (s.produce_channel_id ? encodeChannelModel(s.produce_channel_id, s.produce_model) : findVideo(config, s.produce_model)) : undefined);
    const chosen = value ? (decodeChannelModel(value) ?? { channelId: "", model: value }) : null;
    const submit = (scope: "all" | "selected") => run(`/p/${pid}/produce`, { scope, episodes: scope === "selected" ? picked : [], ...(direct || !chosen ? {} : { model: chosen.model, channel_id: chosen.channelId }) }, true);

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: "生成视频" }]} />
            <PageHeader
                title="生成视频"
                description="按合并校对后的分镜，把连续镜头合成不超过 15 秒的片段调视频模型生成，再拼成每集成片和整部成片。"
                actions={
                    <>
                        {st.episodes?.length ? (
                            <Button icon={<Download size={14} />} href={remakeFile(`/p/${pid}/produce/export.zip`)}>
                                下载成片包
                            </Button>
                        ) : null}
                        <Button icon={<Upload size={14} />} onClick={() => navigate(`/remake/${pid}/manju`)}>
                            导入漫剧
                        </Button>
                        <Button icon={<ListChecks size={14} />} onClick={() => navigate(`/remake/${pid}?tab=jobs`)}>
                            查看任务
                        </Button>
                    </>
                }
            />
            {d.msg ? <Notice>{d.msg}</Notice> : null}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <section className="remake-panel">
                    <h2>模型</h2>
                    {direct ? (
                        <p className="remake-small" style={{ margin: 0 }}>
                            直连 API：<span className="remake-mono">{s.produce_model}</span>（不扣主站积分；管理员在
                            <Link className="remake-link" to="/remake/settings">
                                设置
                            </Link>
                            里关闭直连后改走主站）
                        </p>
                    ) : (
                        <>
                            <p className="remake-small remake-muted" style={{ margin: 0 }}>
                                走主站的视频模型，按你的积分扣费。默认 {s.produce_model}
                                {d.current_model?.price_label ? `（${d.current_model.price_label}）` : ""}，可以换成别的视频模型。
                            </p>
                            <ModelPicker config={config} value={value} capability="video" variant="creation" className="remake-model-picker" placeholder="选择视频模型" onChange={setModel} />
                            {d.models_error ? <Notice tone="warning">没能读到主站的模型目录：{d.models_error}</Notice> : null}
                        </>
                    )}
                    <p className="remake-small remake-muted" style={{ margin: 0 }}>
                        比例 {d.plan?.[0]?.params?.ratio ?? "9:16"} · 分辨率 {s.produce_resolution} · {s.produce_generate_audio ? "生成声音（台词按原文配音）" : "不生成声音"}。
                    </p>
                </section>

                <section className="remake-panel">
                    <h2>生成</h2>
                    {d.plan_error ? (
                        <Notice tone="warning">还不能生成：{d.plan_error}（先完成分集解析和合并校对）</Notice>
                    ) : !d.plan?.length ? (
                        <Notice tone="warning">还没有分镜：先完成分集解析和合并校对。</Notice>
                    ) : (
                        <>
                            <p className="remake-small" style={{ margin: 0 }}>
                                共 {d.episodes.length} 集、{d.plan.length} 段、约 {d.seconds} 秒视频。已经生成好、分镜和设置都没变的段不会重新生成、不重复扣费。
                            </p>
                            {d.can_edit ? (
                                <>
                                    <Checkbox.Group value={picked} onChange={(v) => setPicked(v as number[])} options={d.episodes.map((ep: number) => ({ value: ep, label: `第 ${ep} 集` }))} />
                                    <div className="remake-row">
                                        <Button type="primary" disabled={active} loading={pending} onClick={() => void submit("all")}>
                                            生成全部集
                                        </Button>
                                        <Button disabled={active || !picked.length} onClick={() => void submit("selected")}>
                                            只生成勾选的集
                                        </Button>
                                        {active ? <span className="remake-small remake-muted">成片任务进行中：{d.active[0].message || "排队中"}</span> : null}
                                    </div>
                                </>
                            ) : null}
                            {d.last?.status === "failed" ? <Notice tone="danger">上次生成失败：{String(d.last.error ?? "").slice(-400)}</Notice> : null}
                        </>
                    )}
                </section>

                {st.film && urls[st.film] ? (
                    <section className="remake-panel">
                        <h2>整部成片</h2>
                        <video src={urls[st.film]} controls preload="metadata" style={{ maxHeight: 520, maxWidth: "100%" }} />
                    </section>
                ) : null}

                {(st.episodes ?? []).map((ep: any) => (
                    <section className="remake-panel" key={ep.episode}>
                        <h2>
                            第 {ep.episode} 集{" "}
                            <span className="remake-small remake-muted">
                                {ep.done}/{ep.segments.length} 段 · 约 {ep.seconds} 秒
                            </span>
                        </h2>
                        {ep.film && urls[ep.film] ? <video src={urls[ep.film]} controls preload="metadata" style={{ maxHeight: 480, maxWidth: "100%" }} /> : null}
                        <details>
                            <summary className="remake-small" style={{ cursor: "pointer" }}>
                                各段（{ep.segments.length}）
                            </summary>
                            <table className="remake-table">
                                <thead>
                                    <tr>
                                        <th>段</th>
                                        <th>时长</th>
                                        <th>镜头</th>
                                        <th>状态</th>
                                        <th>视频</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {ep.segments.map((seg: any) => (
                                        <tr key={seg.id}>
                                            <td className="remake-mono">{seg.id}</td>
                                            <td>{seg.seconds} 秒</td>
                                            <td>{seg.shots?.length ?? 0}</td>
                                            <td>
                                                {seg.state === "done" ? (
                                                    <Pill tone="success">已生成</Pill>
                                                ) : ["failed", "rejected"].includes(seg.state) ? (
                                                    <Pill tone="danger">失败</Pill>
                                                ) : seg.state === "running" ? (
                                                    <Pill tone="accent">生成中</Pill>
                                                ) : (
                                                    <Pill>未生成</Pill>
                                                )}
                                                {seg.error && ["failed", "rejected"].includes(seg.state) ? <div className="remake-xs remake-faint">{String(seg.error).slice(0, 160)}</div> : null}
                                            </td>
                                            <td>
                                                {seg.video && urls[seg.video] ? (
                                                    <a className="remake-link" href={urls[seg.video]} target="_blank" rel="noopener noreferrer">
                                                        播放
                                                    </a>
                                                ) : null}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </details>
                    </section>
                ))}
            </div>
        </WorkspacePage>
    );
}

function findVideo(config: ReturnType<typeof useEffectiveConfig>, model: string) {
    for (const ch of config.channels) if (ch.models.includes(model)) return encodeChannelModel(ch.id, model);
    return model;
}

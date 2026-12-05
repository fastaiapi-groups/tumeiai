/** tumeiai: 视频复刻 · 台词校对（改字、说话人、已确认、非台词、补录、本集审核）。对应 drama 的 review.html + _review_row.html。 */
import { useEffect, useState } from "react";
import { App, Button, Checkbox, Input, Radio, Segmented, Select } from "antd";
import { ArrowLeft, Check, Plus } from "lucide-react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";
import { remakePost } from "@/services/api/remake-fastai";

import { Crumbs, Notice, tc, unitWord, useRemakeAction, useRemakeMeta, useRemakePage } from "./remake-shared";
import { useUnitPlayer } from "./unit-page";
import "./remake.css";

export default function RemakeReviewPage() {
    const { pid = "", n = "" } = useParams();
    const [search, setSearch] = useSearchParams();
    const show = search.get("show") ?? "";
    const navigate = useNavigate();
    const location = useLocation();
    const meta = useRemakeMeta().data;
    const page = useRemakePage(`/p/${pid}/u/${n}/review`, { show });
    const { run, pending } = useRemakeAction();
    const player = useUnitPlayer(page.data?.video);
    const [loop, setLoop] = useState(true);
    const [add, setAdd] = useState({ start: "", end: "", text: "" });
    const [status, setStatus] = useState<{ status: string; notes: string } | null>(null);

    useEffect(() => {
        if (!page.data || !location.hash) return;
        const el = document.getElementById(location.hash.slice(1));
        el?.scrollIntoView({ block: "center" });
    }, [page.data, location.hash]);

    if (page.isLoading)
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取台词" />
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
    const stats = d.stats ?? {};
    const rows: any[] = d.rows ?? [];
    const st = status ?? { status: d.review?.status ?? "", notes: d.review?.notes ?? "" };
    const play = (r: any) => {
        if (r.start === null || r.start === undefined) return;
        player.seek(r.start);
        const end = r.end ?? r.start + 2;
        const v = player.ref.current;
        if (!v || !loop) return;
        const stopAt = end + player.offset;
        const onTime = () => {
            if (v.currentTime >= stopAt) v.currentTime = r.start + player.offset;
        };
        v.ontimeupdate = onTime;
    };

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: `第 ${n} ${word}`, to: `/remake/${pid}/units/${n}` }, { label: "台词校对" }]} />
            <PageHeader
                title="台词校对"
                description={`${d.source !== "pack" ? "台词来源：模型抄写 · " : ""}共 ${stats.total ?? 0} 句 · 已确认 ${stats.verified ?? 0} · 人工修正 ${stats.edited ?? 0}${stats.ignored ? ` · 非台词 ${stats.ignored}` : ""}${stats.low ? ` · 低置信度未确认 ${stats.low}` : ""}${stats.unverified_none ? ` · 无置信度未确认 ${stats.unverified_none}` : ""}`}
                actions={
                    <Button icon={<ArrowLeft size={14} />} onClick={() => navigate(`/remake/${pid}/units/${n}`)}>
                        回到单元
                    </Button>
                }
            />
            {d.msg ? <Notice>{d.msg}</Notice> : null}
            {d.read_only ? <Notice>{d.read_only_text}</Notice> : d.source === "pack" && rows.length ? <Notice>这一{word}还没有识别原文（模型抄写），下面是数据里的台词，只能看不能改。</Notice> : null}

            <div className="remake-grid-two" style={{ gridTemplateColumns: "minmax(280px, 2fr) minmax(420px, 3fr)" }}>
                <div style={{ position: "sticky", top: 12, alignSelf: "start", display: "flex", flexDirection: "column", gap: 8 }}>
                    {player.el}
                    {d.video ? (
                        <>
                            <Checkbox
                                checked={loop}
                                onChange={(e) => {
                                    setLoop(e.target.checked);
                                    if (!e.target.checked && player.ref.current) player.ref.current.ontimeupdate = null;
                                }}
                            >
                                <span className="remake-small remake-muted">点一句后循环播放这一句</span>
                            </Checkbox>
                            <p className="remake-hint">点时间跳到这句开头；对着画面核对字幕。改字后按回车或点别处自动保存。</p>
                        </>
                    ) : null}
                </div>

                <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
                    {d.can_edit && stats.total ? (
                        <div className="remake-row" style={{ justifyContent: "space-between" }}>
                            <span className="remake-small remake-muted">
                                勾「已确认」、改说话人会自动保存；改动立刻进数据。{stats.unverified_none ? "模型抄写不给置信度，没有置信度的句子不算高置信度，要逐句核对。" : ""}
                                {show ? `现在只显示了一部分句子，右边两个按钮对整${word}生效。` : ""}
                            </span>
                            <span className="remake-row">
                                <Button size="small" icon={<Check size={12} />} disabled={!stats.unverified_high} onClick={() => void run(`/p/${pid}/u/${n}/review/verify-all`, { scope: "high", show }, true)}>
                                    高置信度的全部确认（{stats.unverified_high ?? 0}）
                                </Button>
                                <ConfirmAll pid={pid} n={n} show={show} word={word} />
                            </span>
                        </div>
                    ) : null}
                    {stats.tiered ? (
                        <div className="remake-row" style={{ justifyContent: "space-between" }}>
                            <Segmented
                                value={show}
                                onChange={(v) => setSearch(v ? { show: String(v) } : {}, { replace: true })}
                                options={[
                                    { value: "", label: "全部" },
                                    { value: "midlow", label: `只看中低 ${(stats.tier_mid ?? 0) + (stats.tier_low ?? 0)}` },
                                    { value: "low", label: `只看低 ${stats.tier_low ?? 0}` },
                                ]}
                            />
                            <span className="remake-xs remake-muted" style={{ maxWidth: 520 }}>
                                说话人置信度：人工指定、分集解析、名字逐字、对照表是高；错一个字、服装外貌是中；认不出、名字对不上、提示只是泛称、低置信并入是低。只是提醒先看哪里，不影响保存和确认。
                            </span>
                        </div>
                    ) : null}
                    <div className="remake-table-wrap">
                        <table className="remake-table">
                            <thead>
                                <tr>
                                    <th>时间</th>
                                    <th>原文</th>
                                    <th>说话人</th>
                                    <th>置信度</th>
                                    <th>已确认</th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                {rows.length ? (
                                    rows.map((r) => <ReviewRow key={r.key} pid={pid} n={n} row={r} names={d.names ?? {}} speakers={d.speakers ?? []} canEdit={!!d.can_edit} onPlay={play} />)
                                ) : (
                                    <tr>
                                        <td colSpan={6} className="remake-empty">
                                            {show ? `这一${word}没有说话人置信度${show === "midlow" ? "中、低" : "低"}的句子。` : "还没有台词：预处理抄写台词完成后会出现在这里。"}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {d.can_edit ? (
                        <div className="remake-grid-two">
                            <section className="remake-panel">
                                <h3>补录一句</h3>
                                <p className="remake-small remake-muted">识别漏掉的、没有字幕的台词，在这里人工补上。</p>
                                <div className="remake-form-grid">
                                    <label className="remake-field">
                                        <span>开始</span>
                                        <Input value={add.start} placeholder="秒数或 分:秒" onFocus={() => !add.start && setAdd({ ...add, start: player.now().toFixed(1) })} onChange={(e) => setAdd({ ...add, start: e.target.value })} />
                                    </label>
                                    <label className="remake-field">
                                        <span>结束</span>
                                        <Input value={add.end} placeholder="秒数或 分:秒" onChange={(e) => setAdd({ ...add, end: e.target.value })} />
                                    </label>
                                </div>
                                <label className="remake-field">
                                    <span>台词</span>
                                    <Input value={add.text} onChange={(e) => setAdd({ ...add, text: e.target.value })} />
                                </label>
                                <div className="remake-row" style={{ justifyContent: "space-between" }}>
                                    <span className="remake-hint">「开始」框获得焦点时自动填播放器当前时间</span>
                                    <Button
                                        size="small"
                                        icon={<Plus size={14} />}
                                        loading={pending}
                                        disabled={!add.start || !add.end || !add.text}
                                        onClick={async () => {
                                            await run(`/p/${pid}/u/${n}/review/add`, { ...add, show }, true);
                                            setAdd({ start: "", end: "", text: "" });
                                        }}
                                    >
                                        补录
                                    </Button>
                                </div>
                            </section>
                            <section className="remake-panel">
                                <h3>本{word}审核</h3>
                                <Radio.Group value={st.status} onChange={(e) => setStatus({ ...st, status: e.target.value })}>
                                    {Object.entries(meta?.enum_labels?.ReviewStatus ?? {}).map(([k, v]) => (
                                        <Radio key={k} value={k}>
                                            {v}
                                        </Radio>
                                    ))}
                                </Radio.Group>
                                <label className="remake-field">
                                    <span>备注</span>
                                    <Input.TextArea rows={2} value={st.notes} onChange={(e) => setStatus({ ...st, notes: e.target.value })} />
                                </label>
                                <div className="remake-actions">
                                    <Button size="small" loading={pending} onClick={() => void run(`/p/${pid}/u/${n}/review/status`, { ...st, show }, true)}>
                                        保存审核状态
                                    </Button>
                                </div>
                            </section>
                        </div>
                    ) : null}
                </div>
            </div>
        </WorkspacePage>
    );
}

function ConfirmAll({ pid, n, show, word }: { pid: string; n: string; show: string; word: string }) {
    const { modal } = App.useApp();
    const { run } = useRemakeAction();
    return (
        <Button
            size="small"
            type="text"
            onClick={() =>
                modal.confirm({
                    title: `把本${word}所有句子都标为已确认？`,
                    content: "包括低置信度、没有置信度的句子。",
                    okText: "全部确认",
                    cancelText: "取消",
                    onOk: () => run(`/p/${pid}/u/${n}/review/verify-all`, { scope: "all", show }, true),
                })
            }
        >
            全部确认
        </Button>
    );
}

function ReviewRow({ pid, n, row, names, speakers, canEdit, onPlay }: { pid: string; n: string; row: any; names: Record<string, string>; speakers: [string, string][]; canEdit: boolean; onPlay: (r: any) => void }) {
    const { message } = App.useApp();
    const [r, setR] = useState(row);
    const [text, setText] = useState<string>(row.text);
    const [saved, setSaved] = useState<string>("");
    useEffect(() => {
        setR(row);
        setText(row.text);
    }, [row]);
    const live = canEdit && !r.ignored;
    const save = async (patch: { text?: string; verified?: boolean; speaker?: string }) => {
        try {
            const res = await remakePost<any>(`/p/${pid}/u/${n}/review/line`, { key: r.key, text: patch.text ?? text, verified: patch.verified ?? !!r.verified, speaker: patch.speaker ?? r.manual_speaker ?? "" });
            if (res?.r) {
                setR(res.r);
                setText(res.r.text);
            }
            setSaved(res?.saved || "已保存");
        } catch (e) {
            message.error(e instanceof Error ? e.message : "保存失败");
        }
    };
    const ignore = async () => {
        try {
            const res = await remakePost<any>(`/p/${pid}/u/${n}/review/ignore`, { key: r.key, on: !r.ignored });
            if (res?.r) setR(res.r);
            setSaved(res?.saved || "");
        } catch (e) {
            message.error(e instanceof Error ? e.message : "保存失败");
        }
    };
    const rid = `ln-${String(r.key).replace(/_/g, "-")}`;
    const tierLow = (r.tier === "mid" || r.tier === "low") && !r.manual_speaker;
    return (
        <tr id={rid} style={{ opacity: r.ignored ? 0.55 : 1, background: r.low ? "color-mix(in srgb, var(--color-warning, #d97706) 8%, transparent)" : undefined }}>
            <td style={{ whiteSpace: "nowrap" }}>
                {r.start !== null && r.start !== undefined ? (
                    <Button size="small" type="text" className="remake-mono" onClick={() => onPlay(r)} title="从这句开头播放">
                        {tc(r.start)}
                    </Button>
                ) : (
                    "—"
                )}
            </td>
            <td style={{ minWidth: 220, width: "52%" }}>
                <Input value={text} disabled={!live} aria-label="台词原文" onChange={(e) => setText(e.target.value)} onPressEnter={() => text !== r.text && void save({ text })} onBlur={() => text !== r.text && void save({ text })} />
                {r.edited ? (
                    <div className="remake-xs remake-link" style={{ marginTop: 4 }}>
                        识别原文：{r.ocr_text}
                    </div>
                ) : null}
                {r.manual ? <div className="remake-xs remake-muted">人工补录</div> : null}
                {r.ignored ? <div className="remake-xs remake-muted">已标为非台词：不进剧本，解析模型也看不到</div> : null}
            </td>
            <td>
                {live && speakers.length ? (
                    <Select
                        size="small"
                        style={{ minWidth: 130 }}
                        value={r.manual_speaker ?? ""}
                        onChange={(v) => void save({ speaker: v })}
                        options={[
                            { value: "", label: r.manual_speaker ? "按解析结果" : r.speaker ? (names[r.speaker] ?? r.speaker) : r.hint ? `待确认：${r.hint}` : "（无）" },
                            ...speakers.map(([cid, cname]) => ({ value: cid, label: r.manual_speaker === cid ? `${cname}（人工）` : cname })),
                        ]}
                    />
                ) : r.speaker ? (
                    <span className="remake-small">{names[r.speaker] ?? r.speaker}</span>
                ) : r.hint ? (
                    <span className="remake-small" style={{ color: "var(--color-warning, #d97706)" }}>
                        待确认：{r.hint}
                    </span>
                ) : (
                    <span className="remake-faint">—</span>
                )}
                {tierLow ? (
                    <div className="remake-xs" style={{ color: r.tier === "low" ? "var(--color-danger, #dc2626)" : "var(--color-warning, #d97706)" }}>
                        {r.tier === "low" ? "低" : "中"}：{r.reason}
                    </div>
                ) : null}
            </td>
            <td style={{ whiteSpace: "nowrap" }}>{typeof r.confidence === "number" ? <span style={r.low ? { color: "var(--color-warning, #d97706)" } : undefined}>{r.confidence.toFixed(2)}</span> : <span className="remake-faint">—</span>}</td>
            <td>
                <Checkbox checked={!!r.verified} disabled={!live} aria-label="已确认" onChange={(e) => void save({ verified: e.target.checked })} />
            </td>
            <td className="is-right" style={{ whiteSpace: "nowrap" }}>
                {canEdit ? (
                    <Button size="small" type="text" onClick={() => void ignore()} title={r.ignored ? "恢复成台词" : "水印、片头字之类不是台词：拼装时跳过"}>
                        {r.ignored ? "恢复" : "非台词"}
                    </Button>
                ) : null}
                {saved ? <div className="remake-xs remake-muted">{saved}</div> : null}
            </td>
        </tr>
    );
}

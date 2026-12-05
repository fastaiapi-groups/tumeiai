/** tumeiai: 视频复刻 · 作品页「数据」：校验、导出 zip、重建、重命名、复制为新短剧、回收站、彻底删除。对应 drama 的 tab_data.html。 */
import { useState } from "react";
import { App, Button, Input, Modal } from "antd";
import { CheckCircle2, Copy, Download, RefreshCw, Trash2 } from "lucide-react";
import { Link } from "react-router";

import { remakeGet, type RemakeData } from "@/services/api/remake-fastai";

import { Notice, Pill, remakeFile, unitWord, useLabel, useRemakeAction, when } from "./remake-shared";

function size(n?: number) {
    if (!n) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < units.length - 1) {
        v /= 1024;
        i += 1;
    }
    return `${v.toFixed(v < 10 && i ? 1 : 0)} ${units[i]}`;
}

export function DataTab({ pid, d: page }: { pid: string; d: RemakeData }) {
    const p = page.p;
    const label = useLabel();
    const { modal } = App.useApp();
    const { run, pending } = useRemakeAction();
    const [title, setTitle] = useState<string>(p.title);
    const [copyTitle, setCopyTitle] = useState<string>(page.copy_title ?? "");
    const [delOpen, setDelOpen] = useState(false);
    const [confirm, setConfirm] = useState("");
    const [report, setReport] = useState<any>(null);
    const check = page.check ?? {};
    const d = page.pack?.drama;
    const plan = page.del_plan;

    const openReport = async () => {
        try {
            setReport(await remakeGet(`/p/${pid}/report`));
        } catch (e) {
            modal.error({ title: "校验报告读取失败", content: e instanceof Error ? e.message : String(e) });
        }
    };

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section className="remake-panel">
                <div className="remake-panel-head">
                    <h3>当前数据</h3>
                    {page.pack ? (
                        <span className="remake-row">
                            <Button size="small" type="text" icon={<CheckCircle2 size={14} />} onClick={() => void openReport()}>
                                校验报告
                            </Button>
                            <Button size="small" icon={<Download size={14} />} href={remakeFile(`/p/${pid}/export`)} disabled={!!check.errors}>
                                导出 zip
                            </Button>
                        </span>
                    ) : null}
                </div>
                {d ? (
                    <>
                        <div className="remake-row">
                            <Pill tone={d.variant?.kind === "adaptation" ? "accent" : "neutral"}>{label(d.variant?.kind, "VariantKind")}</Pill>
                            <Pill>
                                {d.variant?.language}
                                {d.variant?.market ? ` · ${d.variant.market}` : ""}
                            </Pill>
                            <span className="remake-small">
                                {page.n_units} {unitWord(p.form)}
                            </span>
                            {check.errors ? <Pill tone="danger">错误 {check.errors} 个，不能导出</Pill> : check.warnings ? <Pill tone="warning">校验通过 · 警告 {check.warnings} 个</Pill> : <Pill tone="success">校验通过</Pill>}
                            {page.updated ? <span className="remake-xs remake-muted">更新于 {when(page.updated)}</span> : null}
                        </div>
                        {check.unmapped ? <p className="remake-small">其中 {check.unmapped} 处是运行引用的角色编号对不上角色主表：在「角色表」里补登记或改换算，或重新解析那一步，详见校验报告。</p> : null}
                        {d.variant?.derived_from ? (
                            <p className="remake-small">
                                改编自{" "}
                                {page.original ? (
                                    <Link className="remake-link" to={`/remake/${page.original.id}`}>
                                        《{page.original.title}》
                                    </Link>
                                ) : (
                                    <>
                                        <span className="remake-mono">{d.variant.derived_from.drama_id}</span>（{page.link_note}）
                                    </>
                                )}
                            </p>
                        ) : null}
                        {p.input_mode === "none" ? (
                            <p className="remake-small remake-muted">这部剧是导入的数据，没有原片：导入的数据就是它的数据，不重建，网页上也不能改。要修改请导出 zip，改好后在首页「导入数据包」导入成一部新短剧。</p>
                        ) : (
                            <>
                                <p className="remake-small remake-muted">一部剧只有这一份数据：采纳的解析结果加上人工改动，每次解析、人工改动后自动重建，编号只增不改。导出的 zip 可以交给外部智能体改编，改好后在首页「导入数据包」导入成一部新短剧。</p>
                                <div className="remake-row">
                                    <Button size="small" type="text" icon={<RefreshCw size={12} />} loading={pending} onClick={() => void run(`/p/${pid}/draft/rebuild`, { back: `/p/${pid}?tab=data` })}>
                                        重建数据
                                    </Button>
                                    <span className="remake-xs remake-faint">平时不用点：数据没能自动重建时用</span>
                                </div>
                            </>
                        )}
                    </>
                ) : (
                    <div className="remake-empty">还没有数据。全片解析完成后自动生成，之后每次解析、人工改动都会重建。</div>
                )}
            </section>

            <div className="remake-grid-three">
                <section className="remake-panel">
                    <h3>重命名</h3>
                    <label className="remake-field">
                        <span>片名</span>
                        <Input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
                    </label>
                    <p className="remake-hint">改作品名{p.input_mode !== "none" ? "，数据里的片名跟着重建" : "；导入的数据不重建，数据包里的片名不变"}。</p>
                    <div className="remake-actions">
                        <Button size="small" disabled={!title.trim()} onClick={() => void run(`/p/${pid}/rename`, { title })}>
                            保存
                        </Button>
                    </div>
                </section>
                {page.copy_title ? (
                    <section className="remake-panel">
                        <h3>复制为新短剧</h3>
                        <label className="remake-field">
                            <span>新片名</span>
                            <Input value={copyTitle} maxLength={100} onChange={(e) => setCopyTitle(e.target.value)} />
                        </label>
                        <p className="remake-hint">带过去原片、单元清单、整部版、抄写结果、镜头切点和关键帧；不带解析运行、人工改动、角色表和编号表。新剧从全片解析重新开始，对比不同的模型或提示词时不用重新抄写。复制后不会自动开始解析。</p>
                        <div className="remake-actions">
                            <Button size="small" icon={<Copy size={14} />} onClick={() => void run(`/p/${pid}/copy`, { title: copyTitle })}>
                                复制为新短剧
                            </Button>
                        </div>
                    </section>
                ) : null}
                <section className="remake-panel">
                    <h3>移到回收站</h3>
                    <p className="remake-small remake-muted">只是标记为已移到回收站：数据和媒体都不动，首页不再显示，可以恢复。有任务在排队或运行时不能移。</p>
                    <div className="remake-actions">
                        <Button
                            size="small"
                            danger
                            icon={<Trash2 size={14} />}
                            onClick={() =>
                                modal.confirm({
                                    title: `把《${p.title}》移到回收站？`,
                                    content: "首页上不再显示，数据和媒体都不动，需要时可以恢复。",
                                    okText: "移到回收站",
                                    cancelText: "取消",
                                    onOk: () => run(`/p/${pid}/archive`),
                                })
                            }
                        >
                            移到回收站
                        </Button>
                    </div>
                </section>
            </div>

            {plan ? (
                <section className="remake-panel" style={{ borderColor: "var(--color-danger, #dc2626)" }}>
                    <div className="remake-panel-head">
                        <div className="remake-grow">
                            <h3>彻底删除</h3>
                            <p className="remake-small remake-muted">
                                删掉这部作品在库里的全部数据和磁盘上的媒体（{size(plan.usage?.size)}），<b>不进回收站、不能恢复</b>。只是不想在首页看到它，用上面的「移到回收站」。
                            </p>
                            {plan.active_jobs?.length ? <p className="remake-small">还有 {plan.active_jobs.length} 个任务在排队或运行：先在「任务」里取消或等它们结束再删除。</p> : null}
                        </div>
                        <Button danger type="primary" size="small" icon={<Trash2 size={14} />} disabled={!!plan.active_jobs?.length} onClick={() => (setConfirm(""), setDelOpen(true))}>
                            彻底删除…
                        </Button>
                    </div>
                </section>
            ) : null}

            <Modal
                title={`彻底删除《${p.title}》`}
                open={delOpen}
                onCancel={() => setDelOpen(false)}
                okText="彻底删除，不能恢复"
                okButtonProps={{ danger: true, disabled: confirm !== p.title }}
                cancelText="取消"
                confirmLoading={pending}
                onOk={async () => {
                    await run(`/p/${pid}/delete`, { confirm_title: confirm });
                    setDelOpen(false);
                }}
            >
                <Notice tone="danger">
                    <b>删除后不能恢复。</b>库里的数据直接删掉，媒体文件直接从磁盘上删掉，不进回收站。
                </Notice>
                <ul className="remake-small">
                    {plan?.in_db ? <li>库里的数据：预处理和抄写的结果、解析运行、人工改动、角色表、数据</li> : null}
                    {plan?.root ? <li>媒体文件夹：原片、整部版、关键帧、参考图</li> : null}
                    {plan?.finished_jobs ? <li>它的任务记录 {plan.finished_jobs} 条</li> : null}
                </ul>
                <p>输入片名「{p.title}」确认：</p>
                <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
            </Modal>

            <Modal title={report?.title ?? "校验报告"} open={!!report} onCancel={() => setReport(null)} footer={null} width={720}>
                {report ? (
                    <>
                        <Notice tone={report.ok ? "success" : "danger"}>{report.message}</Notice>
                        {(report.issues ?? []).map((i: any, k: number) => (
                            <div key={k} className="remake-row" style={{ alignItems: "flex-start", marginBottom: 8, flexWrap: "nowrap" }}>
                                <Pill tone={i.level === "error" ? "danger" : "warning"}>{i.code}</Pill>
                                <div>
                                    <div>{i.message}</div>
                                    <div className="remake-xs remake-faint remake-mono">
                                        {i.file} {i.path}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </>
                ) : null}
            </Modal>
        </div>
    );
}

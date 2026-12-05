/**
 * tumeiai: 视频复刻 · 作品页右上角「更多」菜单：校验报告、导出数据包、重建数据、重命名、复制为新短剧、移到回收站、彻底删除。
 * 以前是单独的「数据」选项卡；菜单打开时才向 drama 取校验结果和删除清单（/p/:pid/manage）。
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { App, Button, Dropdown, Input, Modal, type MenuProps } from "antd";
import { CheckCircle2, Copy, Download, MoreHorizontal, Pencil, RefreshCw, Trash2 } from "lucide-react";

import { remakeGet, type RemakeData } from "@/services/api/remake-fastai";

import { Notice, Pill, remakeFile, useRemakeAction } from "./remake-shared";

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

type Dialog = "rename" | "copy" | "delete" | "report" | null;

export function ProjectMenu({ pid, p }: { pid: string; p: RemakeData["p"] }) {
    const { modal, message } = App.useApp();
    const { run, pending } = useRemakeAction();
    const [open, setOpen] = useState(false);
    const [dialog, setDialog] = useState<Dialog>(null);
    const [text, setText] = useState("");
    const [report, setReport] = useState<any>(null);
    const manage = useQuery({ queryKey: ["remake", "manage", pid], queryFn: ({ signal }) => remakeGet(`/p/${pid}/manage`, undefined, signal), enabled: open || dialog !== null });
    const m = manage.data;
    const check = m?.check ?? {};
    const plan = m?.del_plan;
    const editableSource = p.input_mode !== "none";

    const show = (d: Dialog, initial = "") => {
        setText(initial);
        setDialog(d);
    };
    const openReport = async () => {
        try {
            setReport(await remakeGet(`/p/${pid}/report`));
            setDialog("report");
        } catch (e) {
            message.error(e instanceof Error ? e.message : "校验报告读取失败");
        }
    };

    const items: MenuProps["items"] = [
        { key: "report", icon: <CheckCircle2 size={14} />, label: "校验报告", disabled: !m?.pack },
        {
            key: "export",
            icon: <Download size={14} />,
            disabled: !m?.pack || !!check.errors,
            label: <a href={remakeFile(`/p/${pid}/export`)}>导出数据包（zip）{check.errors ? <span className="remake-xs remake-muted">：有 {check.errors} 个错误</span> : null}</a>,
        },
        ...(editableSource ? [{ key: "rebuild", icon: <RefreshCw size={14} />, label: "重建数据", disabled: !m?.pack }] : []),
        { type: "divider" as const },
        { key: "rename", icon: <Pencil size={14} />, label: "重命名" },
        ...(m?.copy_title ? [{ key: "copy", icon: <Copy size={14} />, label: "复制为新短剧" }] : []),
        { type: "divider" as const },
        { key: "archive", icon: <Trash2 size={14} />, label: "移到回收站" },
        { key: "delete", icon: <Trash2 size={14} />, danger: true, label: "彻底删除…", disabled: !plan || !!plan.active_jobs?.length },
    ];

    const onClick: MenuProps["onClick"] = ({ key }) => {
        setOpen(false);
        if (key === "report") void openReport();
        else if (key === "rebuild") void run(`/p/${pid}/draft/rebuild`, { back: `/p/${pid}` });
        else if (key === "rename") show("rename", p.title);
        else if (key === "copy") show("copy", m?.copy_title ?? "");
        else if (key === "delete") show("delete");
        else if (key === "archive")
            modal.confirm({
                title: `把《${p.title}》移到回收站？`,
                content: "首页上不再显示，数据和媒体都不动，需要时可以恢复。有任务在排队或运行时不能移。",
                okText: "移到回收站",
                cancelText: "取消",
                onOk: () => run(`/p/${pid}/archive`),
            });
    };

    return (
        <>
            <Dropdown open={open} onOpenChange={setOpen} trigger={["click"]} menu={{ items, onClick }}>
                <Button icon={<MoreHorizontal size={16} />} loading={open && manage.isLoading}>
                    更多
                </Button>
            </Dropdown>

            <Modal
                title="重命名"
                open={dialog === "rename"}
                onCancel={() => setDialog(null)}
                okText="保存"
                cancelText="取消"
                okButtonProps={{ disabled: !text.trim() }}
                confirmLoading={pending}
                onOk={async () => {
                    await run(`/p/${pid}/rename`, { title: text });
                    setDialog(null);
                }}
            >
                <Input value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
                <p className="remake-hint">{editableSource ? "数据里的片名跟着重建。" : "导入的数据不重建，数据包里的片名不变。"}</p>
            </Modal>

            <Modal
                title="复制为新短剧"
                open={dialog === "copy"}
                onCancel={() => setDialog(null)}
                okText="复制"
                cancelText="取消"
                okButtonProps={{ disabled: !text.trim() }}
                confirmLoading={pending}
                onOk={async () => {
                    await run(`/p/${pid}/copy`, { title: text });
                    setDialog(null);
                }}
            >
                <Input value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
                <p className="remake-hint">只在要对比不同模型或提示词时用：带过去原片、单元清单、整部版、抄写结果、镜头切点和关键帧，不带解析运行、人工改动和角色表；复制后不会自动开始解析。平时在这部剧上直接重跑就行。</p>
            </Modal>

            <Modal
                title={`彻底删除《${p.title}》`}
                open={dialog === "delete"}
                onCancel={() => setDialog(null)}
                okText="彻底删除，不能恢复"
                okButtonProps={{ danger: true, disabled: text !== p.title }}
                cancelText="取消"
                confirmLoading={pending}
                onOk={async () => {
                    await run(`/p/${pid}/delete`, { confirm_title: text });
                    setDialog(null);
                }}
            >
                <Notice tone="danger">
                    <b>删除后不能恢复。</b>库里的数据和磁盘上的媒体（{size(plan?.usage?.size)}）直接删掉，不进回收站。只是不想在首页看到它，用「移到回收站」。
                </Notice>
                <ul className="remake-small">
                    {plan?.in_db ? <li>库里的数据：预处理和抄写的结果、解析运行、人工改动、角色表、数据</li> : null}
                    {plan?.root ? <li>媒体文件夹：原片、整部版、关键帧、参考图</li> : null}
                    {plan?.finished_jobs ? <li>它的任务记录 {plan.finished_jobs} 条</li> : null}
                </ul>
                <p>输入片名「{p.title}」确认：</p>
                <Input value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
            </Modal>

            <Modal title={report?.title ?? "校验报告"} open={dialog === "report"} onCancel={() => setDialog(null)} footer={null} width={720}>
                {report ? (
                    <>
                        <Notice tone={report.ok ? "success" : "danger"}>{report.message}</Notice>
                        {check.unmapped ? <p className="remake-small">其中 {check.unmapped} 处是运行引用的角色编号对不上角色主表：在「角色表」里补登记或改换算，或重新解析那一步。</p> : null}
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
        </>
    );
}

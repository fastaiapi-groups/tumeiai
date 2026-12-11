/** tumeiai: 视频复刻 · 回收站（恢复、彻底删除）。 */
import { useState } from "react";
import { Button, Input, Modal } from "antd";
import { RotateCcw, Trash2 } from "lucide-react";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState, WorkspaceState } from "@/components/layout/workspace-state";

import { Crumbs, Notice, useRemakeAction, useRemakePage, useRemakeViewAll } from "./remake-shared";
import "./remake.css";

export default function RemakeTrashPage() {
    const view = useRemakeViewAll();
    const page = useRemakePage("/trash", view.params);
    const { run, pending } = useRemakeAction();
    const [target, setTarget] = useState<{ id: string; title: string } | null>(null);
    const [confirm, setConfirm] = useState("");

    if (page.isLoading)
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取回收站" />
            </WorkspacePage>
        );
    if (page.isError || !page.data)
        return (
            <WorkspacePage>
                <WorkspaceErrorState onRetry={() => void page.refetch()} />
            </WorkspacePage>
        );
    const items: Array<[{ id: string; title: string; owner_user_id?: string | null }, string]> = page.data.items ?? [];
    const owners: Record<string, string> = page.data.owners ?? {};
    return (
        <WorkspacePage>
            <Crumbs items={[{ label: "回收站" }]} />
            <PageHeader title="回收站" description="移到回收站的作品：数据和视频都还在，可以恢复；彻底删除会连同文件存储里的视频一起删掉，不能恢复。" actions={view.toggle} />
            {page.data.error ? <Notice tone="warning">{page.data.error}</Notice> : null}
            {items.length ? (
                <div className="remake-list">
                    {items.map(([p, at]) => (
                        <div className="remake-list-row" key={p.id}>
                            <div className="remake-grow">
                                <b>{p.title}</b> <span className="remake-mono remake-xs remake-faint">{p.id}</span>
                                {view.viewAll ? <span className="remake-xs remake-muted"> · {p.owner_user_id ? (owners[p.owner_user_id] ?? p.owner_user_id) : "命令行"}</span> : null}
                                <div className="remake-small remake-muted">{new Date(at).toLocaleString("zh-CN")} 移到回收站</div>
                            </div>
                            <Button size="small" icon={<RotateCcw size={14} />} onClick={() => void run(`/trash/${p.id}/restore`)} disabled={pending}>
                                恢复
                            </Button>
                            <Button size="small" danger icon={<Trash2 size={14} />} onClick={() => (setTarget(p), setConfirm(""))}>
                                彻底删除…
                            </Button>
                        </div>
                    ))}
                </div>
            ) : (
                <WorkspaceState title="回收站是空的" description="在作品的「数据」页可以把作品移到回收站。" />
            )}
            <Modal
                title={target ? `彻底删除《${target.title}》` : ""}
                open={!!target}
                onCancel={() => setTarget(null)}
                okText="彻底删除，不能恢复"
                okButtonProps={{ danger: true, disabled: confirm !== target?.title }}
                cancelText="取消"
                confirmLoading={pending}
                onOk={async () => {
                    if (!target) return;
                    await run(`/trash/${target.id}/delete`, { confirm_title: confirm });
                    setTarget(null);
                }}
            >
                <Notice tone="danger">
                    <b>删除后不能恢复。</b>库里的数据、本机的视频图片、文件存储里的视频都会删掉。
                </Notice>
                <p>输入片名「{target?.title}」确认：</p>
                <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
            </Modal>
        </WorkspacePage>
    );
}

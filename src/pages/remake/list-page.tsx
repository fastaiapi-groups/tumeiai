/** tumeiai: 视频复刻 · 作品列表（drama 首页）。 */
import { useRef, useState } from "react";
import { App, Button, Modal } from "antd";
import { Paintbrush, Plus, Settings, Trash2, Upload } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState, WorkspaceState } from "@/components/layout/workspace-state";
import { remakePost, remakeRoute } from "@/services/api/remake-fastai";
import { useUserStore } from "@/stores/use-user-store";

import { Notice, shortModel, stamp, Tag, unitWord, useRemakeMeta, useRemakePage, useRemakeViewAll } from "./remake-shared";
import "./remake.css";

export default function RemakeListPage() {
    const navigate = useNavigate();
    const { message } = App.useApp();
    const view = useRemakeViewAll();
    const query = useRemakePage("/", view.params, { poll: (d) => (d?.cards ?? []).some((c: { running?: boolean }) => c.running) });
    const meta = useRemakeMeta().data;
    const isAdmin = useUserStore((s) => s.user?.role === "admin");
    const [importOpen, setImportOpen] = useState(false);
    const [importing, setImporting] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);

    if (query.isLoading)
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取作品" />
            </WorkspacePage>
        );
    if (query.isError || !query.data)
        return (
            <WorkspacePage>
                <WorkspaceErrorState description={query.error instanceof Error ? query.error.message : "作品列表暂时无法读取。"} onRetry={() => void query.refetch()} />
            </WorkspacePage>
        );
    const d = query.data;
    const cards: Array<{ p: { id: string; title: string; form: string; input_mode: string; model: string; created_at?: string }; units: number; progress: string; running: boolean; owner?: string }> = d.cards ?? [];

    const importPack = async () => {
        const file = fileRef.current?.files?.[0];
        if (!file) return message.warning("请选择一个 zip 数据包");
        setImporting(true);
        try {
            const r = await remakePost("/import", { file });
            setImportOpen(false);
            navigate(remakeRoute(r.redirect));
        } catch (e) {
            message.error(e instanceof Error ? e.message : "导入失败");
        } finally {
            setImporting(false);
        }
    };

    const actions = (
        <>
            {view.toggle}
            {d.trash_count ? (
                <Button icon={<Trash2 size={16} />} onClick={() => navigate("/remake/trash")}>
                    回收站（{d.trash_count}）
                </Button>
            ) : null}
            {isAdmin ? (
                <Button icon={<Settings size={16} />} onClick={() => navigate("/remake/settings")}>
                    设置
                </Button>
            ) : null}
            <Button icon={<Paintbrush size={16} />} onClick={() => navigate("/remake/repaint")}>
                重绘
            </Button>
            <Button icon={<Upload size={16} />} onClick={() => setImportOpen(true)}>
                导入数据包
            </Button>
            <Button type="primary" icon={<Plus size={16} />} onClick={() => navigate("/remake/new")}>
                新建作品
            </Button>
        </>
    );

    return (
        <WorkspacePage>
            <PageHeader title="视频复刻" description="把短剧拆成人物关系、剧本和分镜，再按分镜生成视频、导入漫剧或重绘。" meta={cards.length ? <span>{cards.length} 部</span> : undefined} actions={actions} />
            {d.broken?.length ? (
                <Notice tone="warning">
                    有 {d.broken.length} 部作品的数据读不了，列表先跳过了：{d.broken.join("、")}
                </Notice>
            ) : null}
            {cards.length ? (
                <div className="remake-cards">
                    {cards.map((c) => (
                        <Link key={c.p.id} to={`/remake/${c.p.id}`} className="remake-card">
                            <div className="remake-card-head">
                                <h3>{c.p.title}</h3>
                                <Tag>{c.p.form === "film" ? "电影" : "短剧"}</Tag>
                            </div>
                            <div className="remake-card-meta">
                                <span>
                                    {c.units || "—"} {unitWord(c.p.form)}
                                </span>
                                <span>{meta?.input_modes[c.p.input_mode] ?? ""}</span>
                                {c.p.input_mode !== "none" ? <span>{shortModel(c.p.model)}</span> : null}
                                {view.viewAll && c.owner ? <span>{c.owner}</span> : null}
                            </div>
                            <div className="remake-card-foot">
                                {c.running ? <Tag color="processing">{c.progress}</Tag> : <span>{c.progress}</span>}
                                <span className="remake-mono remake-xs remake-faint">{stamp(c.p.created_at)}</span>
                            </div>
                        </Link>
                    ))}
                </div>
            ) : (
                <WorkspaceState
                    title={view.viewAll ? "所有用户都还没有作品" : "还没有作品"}
                    description="上传视频新建一部，或者导入已有的数据包。"
                    action={
                        <Button type="primary" icon={<Plus size={16} />} onClick={() => navigate("/remake/new")}>
                            新建作品
                        </Button>
                    }
                    secondaryAction={<Button onClick={() => setImportOpen(true)}>导入数据包</Button>}
                />
            )}
            <Modal title="导入数据包" open={importOpen} onCancel={() => setImportOpen(false)} onOk={() => void importPack()} okText="导入" cancelText="取消" confirmLoading={importing}>
                <p className="remake-muted">选择一个 DramaPack 的 zip，导入成一部新短剧（只有数据、没有原片）。导入时会先校验，有错误不会保存。</p>
                <input ref={fileRef} type="file" accept=".zip,application/zip" />
            </Modal>
        </WorkspacePage>
    );
}

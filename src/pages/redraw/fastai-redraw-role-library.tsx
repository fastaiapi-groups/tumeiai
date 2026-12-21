// fastai: 用户级角色库（P3，§18.8）——跨剧复用的角色。来源：剧集素材库「存入角色库」或上传图片导入（导入后 AI 写描述、打标签）。
// 传入 projectId 时按名字给出推荐，点「套用」才替换本集二创角色的设定图。
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Input, Tag } from "antd";
import { useRef, useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { applyRedrawRole, deleteRedrawLibraryAsset, describeRedrawRole, importRedrawRole, listRedrawRoles, replaceRedrawLibraryImage, updateRedrawRole, type RedrawRole } from "@/services/api/redraw-fastai";
import { resourceFileUrl, uploadResourceFile } from "@/services/api/resources";

export const ROLE_QUERY_KEY = "redraw-roles";

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "操作失败");

function tagList(role: RedrawRole) {
    const t = role.tags;
    if (!t) return [];
    return [t.gender, t.age, t.region, t.era, t.style, ...(t.features ?? [])].filter(Boolean) as string[];
}

export function RedrawRoleLibrary({ projectId, onApplied }: { projectId?: string; onApplied?: () => void }) {
    const { message, modal } = App.useApp();
    const queryClient = useQueryClient();
    const roles = useQuery({
        queryKey: [ROLE_QUERY_KEY, projectId ?? ""],
        queryFn: ({ signal }) => listRedrawRoles(projectId, signal),
        // 有正在写描述的条目时轮询，写完自动显示。
        refetchInterval: (query) => (query.state.data?.some((r) => r.describeState === "running") ? 5000 : false),
    });
    const refresh = () => queryClient.invalidateQueries({ queryKey: [ROLE_QUERY_KEY] });
    const importRef = useRef<HTMLInputElement>(null);
    const replaceRef = useRef<HTMLInputElement>(null);
    const [importing, setImporting] = useState<{ file: File; name: string } | null>(null);
    const [replaceTarget, setReplaceTarget] = useState<RedrawRole | null>(null);
    const [editing, setEditing] = useState<{ role: RedrawRole; name: string; aliases: string; description: string } | null>(null);

    const run = useMutation({
        mutationFn: (fn: () => Promise<unknown>) => fn(),
        onSuccess: () => void refresh(),
        onError: (error) => message.error(errorMessage(error)),
    });

    const doImport = async () => {
        if (!importing) return;
        await run.mutateAsync(async () => {
            const resource = await uploadResourceFile(importing.file, "image", { fileName: importing.file.name });
            return importRedrawRole(resource.id, importing.name);
        });
        message.success("已导入，AI 正在写描述和标签");
        setImporting(null);
    };

    const apply = (role: RedrawRole, assetId: string, name: string) =>
        modal.confirm({
            title: `用「${role.canonicalName}」的图替换本集「${name}」的设定图？`,
            content: "本集这个角色的设定图直接换成角色库的图，已出的视频保留，需要时在镜头里重做。",
            okText: "套用",
            cancelText: "取消",
            onOk: async () => {
                await run.mutateAsync(() => applyRedrawRole(projectId!, assetId, role.id));
                message.success("已套用");
                onApplied?.();
            },
        });

    return (
        <div className="fastai-redraw-form">
            <div className="fastai-redraw-row">
                <span className="fastai-redraw-muted">跨剧复用的角色。{projectId ? "和本集同名的角色会标出来，点「套用」才替换。" : "在转绘项目里打开可以套用到本集。"}</span>
                <span className="fastai-redraw-spacer" />
                <Button size="small" onClick={() => importRef.current?.click()}>
                    上传图片导入
                </Button>
            </div>
            <input
                ref={importRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) setImporting({ file, name: file.name.replace(/\.[^.]+$/, "") });
                }}
            />
            <input
                ref={replaceRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file || !replaceTarget) return;
                    void run.mutateAsync(async () => {
                        const resource = await uploadResourceFile(file, "image", { fileName: file.name });
                        return replaceRedrawLibraryImage(replaceTarget.id, resource.id);
                    });
                }}
            />
            {roles.isError ? <p className="fastai-redraw-muted">{errorMessage(roles.error)}</p> : null}
            {roles.data && !roles.data.length ? <p className="fastai-redraw-muted">角色库还是空的。可以在剧集素材库里把角色「存入角色库」，或上传图片导入。</p> : null}
            <ul className="fastai-redraw-library-grid">
                {roles.data?.map((role) => (
                    <li key={role.id}>
                        {role.imageResourceId ? <img src={resourceFileUrl(role.imageResourceId)} alt={role.canonicalName} loading="lazy" /> : <div className="fastai-redraw-library-noimg">没有图</div>}
                        <strong>{role.canonicalName}</strong>
                        <span className="fastai-redraw-muted">
                            {role.source === "upload" ? "上传" : "来自剧集"} · 用过 {role.episodes} 集
                        </span>
                        {role.describeState === "running" ? <span className="fastai-redraw-muted">AI 正在写描述…</span> : null}
                        {role.describeState === "failed" ? <span className="fastai-redraw-muted">写描述失败：{role.describeError}</span> : null}
                        {tagList(role).length ? (
                            <div>
                                {tagList(role).map((tag) => (
                                    <Tag key={tag}>{tag}</Tag>
                                ))}
                            </div>
                        ) : null}
                        {role.matches?.map((match) => (
                            <div key={match.assetId}>
                                <Tag color={match.warning ? "default" : "processing"}>
                                    {match.reason}：{match.name}
                                </Tag>
                                {match.warning ? (
                                    <span className="fastai-redraw-muted">{match.warning}</span>
                                ) : (
                                    <Button size="small" type="primary" disabled={run.isPending} onClick={() => apply(role, match.assetId, match.name)}>
                                        套用
                                    </Button>
                                )}
                            </div>
                        ))}
                        <div>
                            <Button size="small" onClick={() => setEditing({ role, name: role.canonicalName, aliases: role.aliases.join("、"), description: role.description })}>
                                编辑
                            </Button>
                            <Button
                                size="small"
                                onClick={() => {
                                    setReplaceTarget(role);
                                    replaceRef.current?.click();
                                }}
                            >
                                换图
                            </Button>
                            {role.describeState !== "running" ? (
                                <Button size="small" disabled={run.isPending} onClick={() => void run.mutateAsync(() => describeRedrawRole(role.id))}>
                                    AI 写描述
                                </Button>
                            ) : null}
                            <Button
                                size="small"
                                type="text"
                                danger
                                onClick={() =>
                                    modal.confirm({
                                        title: `从角色库删除「${role.canonicalName}」？`,
                                        content: "已经套用过的集不受影响。",
                                        okText: "删除",
                                        okButtonProps: { danger: true },
                                        cancelText: "取消",
                                        onOk: () => run.mutateAsync(() => deleteRedrawLibraryAsset(role.id)),
                                    })
                                }
                            >
                                删除
                            </Button>
                        </div>
                    </li>
                ))}
            </ul>
            <AppModal open={!!importing} title="导入角色" okText="导入" cancelText="取消" okButtonProps={{ disabled: !importing?.name.trim(), loading: run.isPending }} onCancel={() => setImporting(null)} onOk={() => void doImport()}>
                <label className="fastai-redraw-form">
                    <span className="fastai-redraw-muted">角色名（套用时按名字匹配）</span>
                    <Input maxLength={80} value={importing?.name} onChange={(event) => importing && setImporting({ ...importing, name: event.target.value })} />
                </label>
            </AppModal>
            <AppModal
                open={!!editing}
                title="编辑角色"
                okText="保存"
                cancelText="取消"
                okButtonProps={{ loading: run.isPending }}
                onCancel={() => setEditing(null)}
                onOk={async () => {
                    if (!editing) return;
                    await run.mutateAsync(() =>
                        updateRedrawRole(editing.role.id, {
                            name: editing.name,
                            aliases: editing.aliases
                                .split(/[、,，\s]+/)
                                .map((a) => a.trim())
                                .filter(Boolean),
                            description: editing.description,
                        }),
                    );
                    setEditing(null);
                }}
            >
                <div className="fastai-redraw-form">
                    <label>
                        <span>名字</span>
                        <Input maxLength={80} value={editing?.name} onChange={(event) => editing && setEditing({ ...editing, name: event.target.value })} />
                    </label>
                    <label>
                        <span>别名（顿号分隔）</span>
                        <Input value={editing?.aliases} onChange={(event) => editing && setEditing({ ...editing, aliases: event.target.value })} />
                    </label>
                    <label>
                        <span>描述</span>
                        <Input.TextArea rows={4} maxLength={1000} value={editing?.description} onChange={(event) => editing && setEditing({ ...editing, description: event.target.value })} />
                    </label>
                </div>
            </AppModal>
        </div>
    );
}

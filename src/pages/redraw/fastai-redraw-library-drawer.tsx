// fastai: 剧集素材库（P3，§10.4）——按剧名和画风分组的角色、场景、道具。
// 后续集自动复用这里的设定图；换图或删除只影响之后的集，已完成的集不变。
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Tabs } from "antd";
import { useRef, useState } from "react";

import { AppDrawer } from "@/components/ui/product/app-drawer";
import { deleteRedrawLibraryAsset, listRedrawSeriesLibrary, replaceRedrawLibraryImage, saveRedrawRoleFromSeries, type RedrawLibraryAsset } from "@/services/api/redraw-fastai";
import { resourceFileUrl, uploadResourceFile } from "@/services/api/resources";

import { RedrawRoleLibrary, ROLE_QUERY_KEY } from "./fastai-redraw-role-library";

const TYPE_LABEL: Record<string, string> = { character: "角色", scene: "场景", prop: "道具" };

export function RedrawLibraryDrawer({ open, onClose, projectId, onApplied }: { open: boolean; onClose: () => void; projectId?: string; onApplied?: () => void }) {
    const { message, modal } = App.useApp();
    const queryClient = useQueryClient();
    const inputRef = useRef<HTMLInputElement>(null);
    const [target, setTarget] = useState<RedrawLibraryAsset | null>(null);
    const library = useQuery({ queryKey: ["redraw-series-library"], queryFn: ({ signal }) => listRedrawSeriesLibrary(signal), enabled: open });
    const refresh = () => queryClient.invalidateQueries({ queryKey: ["redraw-series-library"] });
    const fail = (error: unknown) => message.error(error instanceof Error ? error.message : "操作失败");

    const replace = useMutation({
        mutationFn: async ({ item, file }: { item: RedrawLibraryAsset; file: File }) => {
            const resource = await uploadResourceFile(file, "image", { fileName: file.name });
            return replaceRedrawLibraryImage(item.id, resource.id);
        },
        onSuccess: () => {
            message.success("已换图，之后的集会用新图");
            void refresh();
        },
        onError: fail,
    });
    const remove = useMutation({ mutationFn: deleteRedrawLibraryAsset, onSuccess: () => void refresh(), onError: fail });
    const toRole = useMutation({
        mutationFn: saveRedrawRoleFromSeries,
        onSuccess: (role) => {
            message.success(`已存入角色库：${role.canonicalName}`);
            void queryClient.invalidateQueries({ queryKey: [ROLE_QUERY_KEY] });
        },
        onError: fail,
    });

    const confirmRemove = (item: RedrawLibraryAsset) =>
        modal.confirm({
            title: `从素材库删除「${item.cast?.name || item.canonicalName}」？`,
            content: "已完成的集不受影响；之后的集遇到这个角色会重新生成设定图。",
            okText: "删除",
            okButtonProps: { danger: true },
            cancelText: "取消",
            onOk: () => remove.mutateAsync(item.id),
        });

    return (
        <AppDrawer title="素材库" open={open} onClose={onClose} width={680}>
            <Tabs
                defaultActiveKey={projectId ? "roles" : "series"}
                items={[
                    { key: "series", label: "剧集素材库", children: seriesPanel() },
                    { key: "roles", label: "角色库", children: open ? <RedrawRoleLibrary projectId={projectId} onApplied={onApplied} /> : null },
                ]}
            />
        </AppDrawer>
    );

    function seriesPanel() {
        return (
            <>
                <p className="fastai-redraw-muted">同一部剧、同一画风的后续集会自动沿用这里的角色名字、外观和设定图。剧名为空的项目不入库。</p>
                {library.isLoading ? <p className="fastai-redraw-muted">加载中…</p> : null}
                {library.isError ? <p className="fastai-redraw-muted">{library.error instanceof Error ? library.error.message : "加载失败"}</p> : null}
                {library.data && !library.data.length ? <p className="fastai-redraw-muted">还没有素材。批量转绘或带剧名的画风转绘出完设定图后会自动入库。</p> : null}
                <input
                    ref={inputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file && target) replace.mutate({ item: target, file });
                    }}
                />
                {library.data?.map((group) => (
                    <section key={`${group.seriesKey}:${group.variant}`} className="fastai-redraw-library-group">
                        <h3>
                            {group.seriesName || group.seriesKey}
                            <small>{group.variantLabel}</small>
                        </h3>
                        <ul className="fastai-redraw-library-grid">
                            {group.assets.map((item) => (
                                <li key={item.id}>
                                    {item.imageResourceId ? <img src={resourceFileUrl(item.imageResourceId)} alt={item.canonicalName} loading="lazy" /> : <div className="fastai-redraw-library-noimg">没有图</div>}
                                    <strong>{item.cast?.name || item.canonicalName}</strong>
                                    <span className="fastai-redraw-muted">
                                        {TYPE_LABEL[item.type] ?? item.type}
                                        {item.cast ? ` · 原片「${item.canonicalName}」` : ""} · {item.episodes} 集
                                    </span>
                                    <div>
                                        <Button
                                            size="small"
                                            loading={replace.isPending && target?.id === item.id}
                                            onClick={() => {
                                                setTarget(item);
                                                inputRef.current?.click();
                                            }}
                                        >
                                            换图
                                        </Button>
                                        {item.type === "character" && item.imageResourceId ? (
                                            <Button size="small" loading={toRole.isPending && toRole.variables === item.id} onClick={() => toRole.mutate(item.id)}>
                                                存入角色库
                                            </Button>
                                        ) : null}
                                        <Button size="small" type="text" danger onClick={() => confirmRemove(item)}>
                                            删除
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
            </>
        );
    }
}

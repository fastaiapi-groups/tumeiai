// fastai: 管理员查看所有人的项目。列表页的"查看所有人"开关（只有管理员看得到），
// 以及代看时固定在页面底部的提示条。权限由后端校验，这里只管入口和提示。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, Switch, Table } from "antd";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { isAdminViewPath, isAdminViewQueryKey, setAdminViewTarget, useAdminViewStore } from "@/lib/fastai-admin-view";
import { workspacePagePath } from "@/lib/workspace-routes";
import { listAllProjectsForAdmin, type AdminProjectModule, type AdminProjectRow } from "@/services/api/admin-view-fastai";
import { useUserStore } from "@/stores/use-user-store";

import "./fastai-admin-view.css";

const STATUS_LABEL: Record<string, string> = {
    draft: "草稿",
    queued: "排队中",
    running: "进行中",
    paused: "已暂停",
    waiting_user: "等待处理",
    succeeded: "已完成",
    completed: "已完成",
    failed: "失败",
    cancelled: "已取消",
};

const MODULE_TEXT: Record<AdminProjectModule, { title: string; open: string }> = {
    redraw: { title: "项目", open: "打开" },
    "manju-batch": { title: "任务", open: "查看该账号的队列" },
    drama: { title: "作品", open: "打开" },
};

function useSwitchAdminView() {
    const queryClient = useQueryClient();
    return (target: Parameters<typeof setAdminViewTarget>[0]) => {
        setAdminViewTarget(target);
        // 这些模块的缓存属于另一个账号：清掉旧数据并重新读取。
        void queryClient.resetQueries({ predicate: (query) => isAdminViewQueryKey(query.queryKey) });
    };
}

/** 列表页的"查看所有人"开关和全站项目表，只有管理员看得到。 */
export function FastaiAdminAllProjects({ module }: { module: AdminProjectModule }) {
    const user = useUserStore((state) => state.user);
    const target = useAdminViewStore((state) => state.target);
    const navigate = useNavigate();
    const switchView = useSwitchAdminView();
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const isAdmin = user?.role === "admin";
    const list = useQuery({
        queryKey: ["fastai-admin-all-projects", module, search, page, pageSize],
        queryFn: ({ signal }) => listAllProjectsForAdmin(module, search, page, pageSize, signal),
        enabled: isAdmin && open,
        placeholderData: (previous) => previous,
    });
    if (!isAdmin || !user) return null;
    const text = MODULE_TEXT[module];

    const openRow = (row: AdminProjectRow) => {
        switchView(row.ownerId === user.id ? null : { adminId: user.id, userId: row.ownerId, name: row.ownerName || row.ownerEmail || row.ownerId });
        if (module === "redraw") navigate(`/redraw/${encodeURIComponent(row.id)}`);
        else if (module === "drama") navigate(`/projects/${encodeURIComponent(row.id)}`);
        else setOpen(false);
    };

    return (
        <section className="fastai-admin-all">
            <div className="fastai-admin-all-head">
                <label>
                    <Switch size="small" checked={open} onChange={setOpen} />
                    查看所有人
                </label>
                <span className="hint">仅管理员可见。打开别人的{text.title}后以对方身份操作，费用记在对方账号。</span>
                {open ? (
                    <Input.Search
                        allowClear
                        placeholder={`搜索${text.title}名称、用户名或邮箱`}
                        onSearch={(value) => {
                            setSearch(value.trim());
                            setPage(1);
                        }}
                    />
                ) : null}
            </div>
            {open ? (
                <Table<AdminProjectRow>
                    size="small"
                    rowKey="id"
                    tableLayout="fixed"
                    scroll={{ x: 720 }}
                    loading={list.isFetching}
                    dataSource={list.data?.items ?? []}
                    locale={{ emptyText: list.isError ? "读取失败，请重试" : `没有${text.title}` }}
                    pagination={{
                        current: page,
                        pageSize,
                        total: list.data?.total ?? 0,
                        showSizeChanger: true,
                        showTotal: (total) => `共 ${total} 个`,
                        onChange: (nextPage, nextSize) => {
                            setPage(nextSize === pageSize ? nextPage : 1);
                            setPageSize(nextSize);
                        },
                    }}
                    columns={[
                        { title: text.title, dataIndex: "title", ellipsis: true, render: (value: string) => value || "未命名" },
                        {
                            title: "所属账号",
                            width: 190,
                            render: (_, row) => (
                                <span className="fastai-admin-all-owner">
                                    {row.ownerName || row.ownerId}
                                    {row.ownerId === user.id ? "（我）" : ""}
                                    {row.ownerEmail ? <small>{row.ownerEmail}</small> : null}
                                </span>
                            ),
                        },
                        { title: "状态", dataIndex: "status", width: 90, render: (value: string) => STATUS_LABEL[value] || value || "-" },
                        { title: "最近更新", dataIndex: "updatedAt", width: 160, render: (value: string) => (value ? new Date(value).toLocaleString("zh-CN", { hour12: false }) : "-") },
                        {
                            title: "操作",
                            width: module === "manju-batch" ? 160 : 80,
                            render: (_, row) => (
                                <Button size="small" type="link" onClick={() => openRow(row)} disabled={module === "manju-batch" && (target ? target.userId === row.ownerId : row.ownerId === user.id)}>
                                    {text.open}
                                </Button>
                            ),
                        },
                    ]}
                />
            ) : null}
        </section>
    );
}

/** 代看提示条：挂在工作区布局里；离开三个模块或登录账号变了就自动退出代看。 */
export function FastaiAdminViewBar() {
    const user = useUserStore((state) => state.user);
    const target = useAdminViewStore((state) => state.target);
    const location = useLocation();
    const navigate = useNavigate();
    const switchView = useSwitchAdminView();
    const valid = Boolean(target && user?.role === "admin" && user.id === target.adminId);
    const inModule = isAdminViewPath(workspacePagePath(location.pathname));
    useEffect(() => {
        if (target && (!valid || !inModule)) switchView(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在代看对象、账号或页面变化时判断
    }, [target, valid, inModule]);
    if (!target || !valid || !inModule) return null;
    return (
        <div className="fastai-admin-view-bar" role="status">
            <span>
                正在查看 <strong>{target.name}</strong> 的项目
            </span>
            <span className="hint">操作和费用都记在对方账号</span>
            <Button
                size="small"
                type="primary"
                onClick={() => {
                    switchView(null);
                    // 正开着的是对方的项目，退出后自己打不开，回到所在模块的列表。
                    navigate(`/${workspacePagePath(location.pathname).split("/")[1]}`);
                }}
            >
                退出查看
            </Button>
        </div>
    );
}

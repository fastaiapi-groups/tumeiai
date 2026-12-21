// fastai：后台「转绘任务」（§18.14）——全站没结束的转绘项目、最近一天失败的项目和卡住的模型调用；可暂停、取消、释放占用、继续，把卡住的调用标为失败。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Space, Table, Tag } from "antd";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { failRedrawAdminCall, getRedrawAdminTasks, listRedrawFeedback, redrawDiagnosticsUrl, runRedrawAdminAction, type RedrawAdminAction, type RedrawAdminCall, type RedrawAdminProject, type RedrawFeedback } from "@/services/api/redraw-fastai";

import { AdminPageFrame } from "../components/admin-shell";
import { SettingsSectionCard } from "../components/admin-ui";

const STATUS: Record<string, { label: string; color?: string }> = {
    queued: { label: "排队中" },
    running: { label: "运行中", color: "processing" },
    paused: { label: "已暂停", color: "default" },
    waiting_user: { label: "等用户确认", color: "warning" },
    failed: { label: "失败", color: "error" },
};
const ACTION_LABEL: Record<RedrawAdminAction, string> = { pause: "暂停", cancel: "取消", release: "释放占用", resume: "继续" };
const QUERY_KEY = ["admin-redraw-tasks"];

const formatTime = (value?: string) => (value ? new Date(value).toLocaleString("zh-CN", { hour12: false }) : "");
const credits = (micro: number) => (micro / 1_000_000).toFixed(2);

function projectActions(p: RedrawAdminProject): RedrawAdminAction[] {
    if (p.status === "paused" || p.status === "failed") return ["resume", "cancel"];
    return p.leased ? ["pause", "release", "cancel"] : ["pause", "cancel"];
}

export default function RedrawTasksFastaiPage() {
    const { message, modal } = App.useApp();
    const queryClient = useQueryClient();
    const [busy, setBusy] = useState("");
    const tasks = useQuery({ queryKey: QUERY_KEY, queryFn: ({ signal }) => getRedrawAdminTasks(signal), refetchInterval: 15_000 });
    const feedback = useQuery({ queryKey: ["admin-redraw-feedback"], queryFn: ({ signal }) => listRedrawFeedback(signal) });

    const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
        setBusy(key);
        try {
            await fn();
            message.success(done);
            await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
        } catch (error) {
            message.error(error instanceof Error ? error.message : "操作失败");
        } finally {
            setBusy("");
        }
    };

    const act = (p: RedrawAdminProject, action: RedrawAdminAction) => {
        const go = () => void run(`${p.id}:${action}`, () => runRedrawAdminAction(p.id, action), `已${ACTION_LABEL[action]}`);
        if (action !== "cancel" && action !== "release") return go();
        modal.confirm({
            title: `${ACTION_LABEL[action]}「${p.title || p.id}」？`,
            content: action === "cancel" ? "取消后项目不再继续，已花的费用不退。" : "只在跑这个项目的进程已经退出、占用还没过期时使用；进程还活着时释放可能同时跑两份。",
            okText: ACTION_LABEL[action],
            okButtonProps: { danger: action === "cancel" },
            onOk: go,
        });
    };

    const failCall = (call: RedrawAdminCall) =>
        modal.confirm({
            title: "把这条调用标为失败？",
            content: "引擎会按失败处理并重新提交一次。如果上游其实还在跑或已经出了结果，会多花一次钱；只在确认上游任务已经丢失时使用。",
            okText: "标为失败",
            okButtonProps: { danger: true },
            onOk: () => void run(call.id, () => failRedrawAdminCall(call.id), "已标为失败"),
        });

    const data = tasks.data;
    const actions = (
        <Button icon={<RefreshCw className="size-4" />} loading={tasks.isFetching} onClick={() => void tasks.refetch()}>
            刷新
        </Button>
    );

    return (
        <AdminPageFrame title="转绘任务" description="全站没结束的转绘项目和最近一天失败的项目，以及提交后很久没有结果的模型调用。每 15 秒自动刷新。" actions={actions} scroll>
            {tasks.isError ? <p role="alert">{tasks.error instanceof Error ? tasks.error.message : "读取失败"}</p> : null}
            <div className="grid gap-4">
                <SettingsSectionCard title={`项目（${data?.projects.length ?? 0}）`} description="批量转绘发起的项目，来源显示为「批量」。">
                    <Table<RedrawAdminProject>
                        rowKey="id"
                        size="small"
                        loading={tasks.isLoading}
                        dataSource={data?.projects ?? []}
                        pagination={{ pageSize: 20, hideOnSinglePage: true }}
                        scroll={{ x: 960 }}
                        columns={[
                            {
                                title: "项目",
                                render: (_, p) => (
                                    <div>
                                        <Link to={`/redraw/${p.id}`}>{p.title || p.id}</Link>
                                        <div className="text-xs opacity-60">
                                            {p.seriesName ? `${p.seriesName} · ` : ""}
                                            {p.origin === "batch" ? "批量" : "工作台"} · {p.userId}
                                        </div>
                                    </div>
                                ),
                            },
                            {
                                title: "状态",
                                width: 150,
                                render: (_, p) => (
                                    <Space size={4} wrap>
                                        <Tag color={STATUS[p.status]?.color}>{STATUS[p.status]?.label ?? p.status}</Tag>
                                        {p.leased ? <Tag>占用中</Tag> : null}
                                    </Space>
                                ),
                            },
                            { title: "当前步骤", dataIndex: "step", width: 130 },
                            { title: "轮次", dataIndex: "attempts", width: 60 },
                            { title: "已花（积分）", width: 100, render: (_, p) => credits(p.spentMicrocredits) },
                            { title: "更新时间", width: 170, render: (_, p) => formatTime(p.updatedAt) },
                            { title: "错误", dataIndex: "error", ellipsis: true },
                            {
                                title: "操作",
                                width: 220,
                                render: (_, p) => (
                                    <Space size={4} wrap>
                                        {projectActions(p).map((action) => (
                                            <Button key={action} size="small" danger={action === "cancel"} loading={busy === `${p.id}:${action}`} disabled={!!busy} onClick={() => act(p, action)}>
                                                {ACTION_LABEL[action]}
                                            </Button>
                                        ))}
                                    </Space>
                                ),
                            },
                        ]}
                    />
                </SettingsSectionCard>
                <SettingsSectionCard title={`卡住的调用（${data?.stuckCalls.length ?? 0}）`} description={`提交超过 ${data?.stuckAfterMinutes ?? 30} 分钟还没有结果的模型调用。结果未知时引擎不会自己重提，避免重复扣费。`}>
                    <Table<RedrawAdminCall>
                        rowKey="id"
                        size="small"
                        loading={tasks.isLoading}
                        dataSource={data?.stuckCalls ?? []}
                        pagination={{ pageSize: 20, hideOnSinglePage: true }}
                        scroll={{ x: 900 }}
                        columns={[
                            { title: "项目", render: (_, c) => <Link to={`/redraw/${c.projectId}`}>{c.projectId}</Link> },
                            { title: "步骤", dataIndex: "step", width: 120 },
                            { title: "单元", dataIndex: "key", ellipsis: true },
                            { title: "模型", dataIndex: "model", width: 160 },
                            { title: "状态", dataIndex: "state", width: 90 },
                            { title: "提交时间", width: 170, render: (_, c) => formatTime(c.startedAt) },
                            {
                                title: "操作",
                                width: 110,
                                render: (_, c) => (
                                    <Button size="small" danger loading={busy === c.id} disabled={!!busy} onClick={() => failCall(c)}>
                                        标为失败
                                    </Button>
                                ),
                            },
                        ]}
                    />
                </SettingsSectionCard>
                <SettingsSectionCard title={`镜头问题反馈（${feedback.data?.length ?? 0}）`} description="用户在镜头视频页提交的问题。诊断包现场打包：每个镜头的分镜 JSON、原宫格、成片和参考图，已去掉链接、密钥和渠道名。">
                    <Table<RedrawFeedback>
                        rowKey="id"
                        size="small"
                        loading={feedback.isLoading}
                        dataSource={feedback.data ?? []}
                        pagination={{ pageSize: 20, hideOnSinglePage: true }}
                        scroll={{ x: 800 }}
                        columns={[
                            {
                                title: "项目",
                                render: (_, f) => (
                                    <div>
                                        <Link to={`/redraw/${f.projectId}`}>{f.title || f.projectId}</Link>
                                        <div className="text-xs opacity-60">{f.userId}</div>
                                    </div>
                                ),
                            },
                            {
                                title: "问题",
                                render: (_, f) => (
                                    <div>
                                        {f.shots.map((shot) => (
                                            <div key={shot.shotId}>
                                                {[...shot.problems, shot.note].filter(Boolean).join("、")}
                                                {shot.withClip ? "（附原片）" : ""}
                                            </div>
                                        ))}
                                    </div>
                                ),
                            },
                            { title: "时间", width: 170, render: (_, f) => formatTime(f.createdAt) },
                            {
                                title: "操作",
                                width: 120,
                                render: (_, f) => (
                                    <Button size="small" href={redrawDiagnosticsUrl(f.id)}>
                                        下载诊断包
                                    </Button>
                                ),
                            },
                        ]}
                    />
                </SettingsSectionCard>
            </div>
        </AdminPageFrame>
    );
}

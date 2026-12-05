/** tumeiai: 视频复刻 · 作品详情（流程条 + 单元 / 剧总览 / 角色表 / 系统判断 / 任务；改名、导出、删除等在「更多」菜单）。对应 drama 的 project.html。 */
import { Button, Tabs } from "antd";
import { Copy } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";

import { Crumbs, hasActiveJobs, JobList, money, Notice, PipelineSteps, shortModel, Tag, unitWord, useRemakeMeta, useRemakePage, type RemakeStep } from "./remake-shared";
import { CharactersTab } from "./tab-characters";
import { DecisionsTab } from "./tab-decisions";
import { OverviewTab } from "./tab-overview";
import { ProjectMenu } from "./project-menu";
import { UnitsTab } from "./tab-units";
import "./remake.css";

export default function RemakeProjectPage() {
    const { pid = "" } = useParams();
    const [search, setSearch] = useSearchParams();
    const navigate = useNavigate();
    const raw = search.get("tab") || "units";
    const tab = raw === "data" ? "units" : raw; // 旧链接：「数据」选项卡已改成右上角「更多」菜单
    const meta = useRemakeMeta().data;
    const page = useRemakePage(`/p/${pid}`, { tab }, { poll: hasActiveJobs });

    if (page.isLoading)
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取作品" />
            </WorkspacePage>
        );
    if (page.isError || !page.data)
        return (
            <WorkspacePage>
                <Crumbs items={[{ label: pid }]} />
                <WorkspaceErrorState description={page.error instanceof Error ? page.error.message : "作品暂时无法读取。"} onRetry={() => void page.refetch()} />
            </WorkspacePage>
        );
    const d = page.data;
    const p = d.p;
    const tabs: Record<string, string> = d.tabs ?? meta?.tabs ?? {};
    const active = (d.job_list ?? []).filter((j: { status: string }) => j.status === "queued" || j.status === "running").length;

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: p.title }]} />
            <PageHeader
                title={p.title}
                meta={
                    <span className="remake-row">
                        <Tag>{p.form === "film" ? "电影" : "短剧"}</Tag>
                        <Tag>{meta?.input_modes[p.input_mode] ?? p.input_mode}</Tag>
                        {p.input_mode !== "none" ? <Tag>{shortModel(p.model)}</Tag> : null}
                        {d.total_cost ? <span className="remake-small remake-muted">累计花费 {money(d.total_cost)}</span> : null}
                        <span className="remake-mono remake-xs remake-faint">{p.id}</span>
                    </span>
                }
                actions={
                    <span className="remake-row">
                        <Button icon={<Copy size={16} />} onClick={() => navigate(`/remake/${pid}/replicate`)}>
                            忠实复刻
                        </Button>
                        <ProjectMenu pid={pid} p={p} />
                    </span>
                }
            />
            {d.msg ? <Notice>{d.msg}</Notice> : null}
            <PipelineSteps steps={(d.steps ?? []) as RemakeStep[]} />
            <Tabs
                className="remake-tabs"
                activeKey={tab}
                onChange={(key) => setSearch(key === "units" ? {} : { tab: key }, { replace: true })}
                items={Object.entries(tabs).map(([key, label]) => ({
                    key,
                    label:
                        key === "jobs" && active ? (
                            <span>
                                {label} <Tag color="processing">{active}</Tag>
                            </span>
                        ) : (
                            label
                        ),
                }))}
            />
            {tab === "units" ? <UnitsTab pid={pid} d={d} /> : null}
            {tab === "overview" ? <OverviewTab pid={pid} d={d} /> : null}
            {tab === "characters" ? <CharactersTab pid={pid} d={d} /> : null}
            {tab === "decisions" ? <DecisionsTab pid={pid} d={d} /> : null}
            {tab === "jobs" ? (
                <>
                    <p className="remake-muted remake-small">有任务在跑时每 4 秒刷新，全部结束后停止。</p>
                    <JobList jobs={d.job_list ?? []} unit={unitWord(p.form)} pid={pid} />
                </>
            ) : null}
        </WorkspacePage>
    );
}

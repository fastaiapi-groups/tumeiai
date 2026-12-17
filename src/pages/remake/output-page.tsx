/** tumeiai: 视频复刻 · 出片。解析完成后三选一：原样复刻（按分镜生成视频）、改编成漫剧、忠实复刻；导入画布放在下面。各路线的入口只在这里。 */
import { Button } from "antd";
import { Clapperboard, Copy, LayoutDashboard, Play, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate, useParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";

import { Crumbs, Notice, useRemakePage, type RemakeStep } from "./remake-shared";
import "./remake.css";

type Route = { key: string; icon: ReactNode; title: string; use: string; detail: string; to: string; action: string };

export default function RemakeOutputPage() {
    const { pid = "" } = useParams();
    const navigate = useNavigate();
    const page = useRemakePage(`/p/${pid}`);

    if (page.isLoading)
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取" />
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
    const steps = (d.steps ?? []) as RemakeStep[];
    const merged = steps.find((s) => s.key === "merge")?.state === "done";
    const routes: Route[] = [
        {
            key: "produce",
            icon: <Play size={22} aria-hidden />,
            title: "原样复刻",
            use: "按分镜直接生成视频",
            detail: "连续镜头合成不超过 15 秒的段调视频模型生成，再拼成每集成片和整部成片。人物、画风跟原片走。",
            to: `/remake/${pid}/produce`,
            action: "去生成视频",
        },
        {
            key: "manju",
            icon: <Sparkles size={22} aria-hidden />,
            title: "改编成漫剧",
            use: "换画风、人物改名和改性别",
            detail: "选画风和对白语言，每个角色可以改名字、改性别（外貌、声线跟着改），导入漫剧后在那边生成参考图和视频。",
            to: `/remake/${pid}/manju`,
            action: "去改编",
        },
        {
            key: "replicate",
            icon: <Copy size={22} aria-hidden />,
            title: "忠实复刻",
            use: "单集逐镜精确复刻",
            detail: "选一集，按原片逐个镜头复刻，适合要求画面和节奏尽量贴近原片的场景。",
            to: `/remake/${pid}/replicate`,
            action: "去复刻",
        },
    ];

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: "出片" }]} />
            <PageHeader title="出片" description="解析结果有三种用法，选一种开始。之后可以回到这里换另一种。" />
            {!merged ? <Notice tone="warning">合并校对还没完成：现在出片用的是还没合并的分镜，人物、伏笔可能有出入。</Notice> : null}
            <div className="remake-output-routes">
                {routes.map((r) => (
                    <section key={r.key} className="remake-panel remake-output-route">
                        <span className="remake-output-icon">{r.icon}</span>
                        <h2>{r.title}</h2>
                        <strong className="remake-small">{r.use}</strong>
                        <p className="remake-small remake-muted">{r.detail}</p>
                        <Button type={r.key === "produce" ? "primary" : "default"} icon={<Clapperboard size={14} />} onClick={() => navigate(r.to)}>
                            {r.action}
                        </Button>
                    </section>
                ))}
            </div>
            <p className="remake-small remake-muted">
                也可以
                <Button type="link" size="small" icon={<LayoutDashboard size={14} />} onClick={() => navigate(`/remake/${pid}/canvas`)}>
                    导入画布
                </Button>
                ，在无限画布上自己摆镜头。
            </p>
        </WorkspacePage>
    );
}

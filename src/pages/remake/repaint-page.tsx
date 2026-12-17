/**
 * tumeiai: 视频复刻 · 重绘（风格转绘）。新建（/remake/repaint）和某部作品的重绘状态（/remake/:pid/repaint）。
 * 页面主体用共享包 drama-kit 的组件（manju-studio 的重绘面板用的是同一套），这里只提供文件选择、媒体地址和站点外壳。
 */
import { useMemo, useRef, type CSSProperties } from "react";
import { App, Button } from "antd";
import { ListChecks } from "lucide-react";
import { useNavigate, useParams } from "react-router";

import { DramaClient, RepaintCreateForm, RepaintStatusView, useRepaint, type PickedFile } from "@drama-kit";
import "@drama-kit/repaint/repaint.css";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";

import { Crumbs, useRemakePage } from "./remake-shared";
import "./remake.css";

/** drama-kit 的 --dk-host-* 映射到工作台的主题 token，亮暗主题跟随站点。 */
const HOST_THEME = {
    "--dk-host-panel": "var(--surface-card, transparent)",
    "--dk-host-text": "var(--text-primary)",
    "--dk-host-muted": "var(--text-secondary)",
    "--dk-host-border": "var(--border-subtle, var(--border))",
    "--dk-host-primary": "var(--color-primary, var(--ant-color-primary))",
    "--dk-host-danger": "var(--color-danger, #dc2626)",
    "--dk-host-radius": "var(--radius-lg, 12px)",
} as CSSProperties;

const BILLING = "调用解析模型和生成模型时按你的主站积分扣费。转绘成片仍需与原片、参考风格逐段对照。";

export default function RemakeRepaintPage() {
    const { pid } = useParams();
    // baseUrl 是服务根地址（不含 /api/drama/v1，DramaClient 自己加前缀）；同域传空串。
    const client = useMemo(() => new DramaClient({ baseUrl: "" }), []);
    return pid ? <RepaintStatus pid={pid} client={client} /> : <RepaintNew client={client} />;
}

function RepaintNew({ client }: { client: DramaClient }) {
    const navigate = useNavigate();
    const defaults = useRemakePage("/style-transfer");
    const input = useRef<HTMLInputElement>(null);
    const pickFile = (): Promise<PickedFile<File> | null> =>
        new Promise((resolve) => {
            const el = input.current;
            if (!el) return resolve(null);
            el.value = "";
            el.onchange = () => {
                const f = el.files?.[0];
                resolve(f ? { name: f.name, handle: f, sizeBytes: f.size } : null);
            };
            el.oncancel = () => resolve(null);
            el.click();
        });
    return (
        <WorkspacePage>
            <Crumbs items={[{ label: "重绘" }]} />
            <PageHeader title="新建重绘" description="上传原始视频和风格效果参考：保留两份素材，截取指定时长的原片片段，解析台词与分镜后按目标画风重新生成。" />
            <input ref={input} type="file" accept=".mp4,.mov,.mkv,.m4v,.webm,video/*" hidden />
            {defaults.isLoading ? (
                <WorkspaceLoadingState label="正在读取" />
            ) : (
                <div style={HOST_THEME}>
                    <RepaintCreateForm<File>
                        defaultInstruction={defaults.data?.default_instruction ?? ""}
                        pickFile={() => pickFile()}
                        billingNote={BILLING}
                        onSubmit={async (v) => {
                            const pid = await client.createRepaint({ source: v.source.handle, style: v.style?.handle ?? null, title: v.title, duration: v.duration, instruction: v.instruction });
                            navigate(`/remake/${pid}/repaint`);
                        }}
                    />
                </div>
            )}
        </WorkspacePage>
    );
}

function RepaintStatus({ pid, client }: { pid: string; client: DramaClient }) {
    const navigate = useNavigate();
    const { message } = App.useApp();
    const { data, error, refresh } = useRepaint(pid, async (id, signal) => {
        const [view, jobs] = await Promise.all([client.repaint(id, signal), client.jobs(id, signal)]);
        return { view, jobs };
    });
    const act = (fn: () => Promise<unknown>) => async () => {
        try {
            await fn();
            await refresh();
        } catch (e) {
            message.error(e instanceof Error ? e.message : "操作失败");
        }
    };
    if (error && !data)
        return (
            <WorkspacePage>
                <WorkspaceErrorState description={error} onRetry={() => void refresh()} />
            </WorkspacePage>
        );
    if (!data)
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取重绘" />
            </WorkspacePage>
        );
    const title = data.view.p?.title ?? "重绘";
    return (
        <WorkspacePage>
            <Crumbs items={[{ label: title, to: `/remake/${pid}` }, { label: "重绘" }]} />
            <PageHeader
                title={title}
                actions={
                    <Button icon={<ListChecks size={14} />} onClick={() => navigate(`/remake/${pid}?tab=jobs`)}>
                        查看任务
                    </Button>
                }
            />
            <div style={HOST_THEME}>
                <RepaintStatusView
                    view={data.view}
                    jobs={data.jobs}
                    billingNote={BILLING}
                    resolveMedia={(url) => url}
                    actions={{
                        generate: act(() => client.generateRepaint(pid)),
                        resume: act(() => client.resumeRepaint(pid)),
                        optimize: act(async () => {
                            const next = await client.optimizeRepaint(pid);
                            if (next) navigate(`/remake/${next}/repaint`);
                        }),
                    }}
                    extra={
                        <span className="remake-row">
                            <Button size="small" onClick={() => navigate(`/remake/${pid}`)}>
                                查看项目解析
                            </Button>
                            <Button size="small" onClick={() => navigate(`/remake/${pid}/replicate/source-review`)}>
                                核对分镜与台词
                            </Button>
                        </span>
                    }
                />
            </div>
        </WorkspacePage>
    );
}

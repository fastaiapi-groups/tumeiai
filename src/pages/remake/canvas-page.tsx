/** tumeiai: 视频复刻 · 把解析结果导入一张新画布：故事、人物（含关系连线）、场景、道具、每集分镜，都能在画布上改和重新生成。 */
import { useState } from "react";
import { App, Button, Checkbox, Input } from "antd";
import { LayoutDashboard } from "lucide-react";
import { useNavigate, useParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";
import { importRemakeToCanvas } from "@/services/remake-canvas";

import { Crumbs, Notice, useRemakePage } from "./remake-shared";
import "./remake.css";

export default function RemakeCanvasPage() {
    const { pid = "" } = useParams();
    const navigate = useNavigate();
    const { message } = App.useApp();
    const page = useRemakePage(`/p/${pid}/manju`); // 和导入漫剧共用选集数据
    const [picked, setPicked] = useState<number[] | null>(null);
    const [title, setTitle] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [warnings, setWarnings] = useState<string[]>([]);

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
    const episodes: Array<{ n: number; shots: number }> = d.episodes ?? [];
    const eps = picked ?? episodes.map((e) => e.n);

    const submit = async () => {
        if (!eps.length) return void message.warning("请至少勾选一集");
        setBusy(true);
        setWarnings([]);
        try {
            const r = await importRemakeToCanvas(pid, eps, (title ?? p.title).trim());
            if (r.warnings.length) {
                setWarnings(r.warnings);
                message.warning(`画布已建好，有 ${r.warnings.length} 条提示`);
            } else {
                message.success(`已导入 ${r.counts.characters} 个人物、${r.counts.relationships} 条关系、${r.counts.episodes} 集分镜`);
            }
            navigate(`/canvas/${encodeURIComponent(r.id)}`);
        } catch (e) {
            message.error(e instanceof Error ? e.message : "导入失败");
        } finally {
            setBusy(false);
        }
    };

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: "出片", to: `/remake/${pid}/output` }, { label: "导入画布" }]} />
            <PageHeader
                title="导入画布"
                description="新建一张画布，放进故事梗概、世界观与画风、秘密与伏笔，人物参考图和小传（按人物关系连好线），场景、道具，以及每集的分镜表（每个镜头绑定出镜人物和场景）。所有节点都能在画布上修改、改编、重新生成。导入本身不调模型、不扣积分。"
            />
            {warnings.length ? (
                <Notice tone="warning">
                    {warnings.map((w, i) => (
                        <div key={i}>{w}</div>
                    ))}
                </Notice>
            ) : null}
            {d.error ? (
                <Notice tone="warning">{d.error}</Notice>
            ) : d.can_edit ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <section className="remake-panel">
                        <h2>选集</h2>
                        <Checkbox.Group value={eps} onChange={(v) => setPicked(v as number[])} options={episodes.map((e) => ({ value: e.n, label: `第 ${e.n} 集（${e.shots} 镜）` }))} />
                    </section>
                    <section className="remake-panel">
                        <label className="remake-field" style={{ maxWidth: 360 }}>
                            <span>画布名称</span>
                            <Input maxLength={120} value={title ?? p.title} onChange={(e) => setTitle(e.target.value)} />
                        </label>
                    </section>
                    <div className="remake-row">
                        <Button type="primary" icon={<LayoutDashboard size={14} />} loading={busy} onClick={() => void submit()}>
                            导入画布
                        </Button>
                    </div>
                </div>
            ) : (
                <Notice tone="warning">只有作品的创建者可以导入。</Notice>
            )}
        </WorkspacePage>
    );
}

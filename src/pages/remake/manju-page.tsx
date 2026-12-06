/** tumeiai: 视频复刻 · 把解析出的分镜导入主站漫剧（新建一部，或插到已有漫剧第 X 集前后 / 末尾）。对应 drama 的 manju.html、manju_done.html。 */
import { useState } from "react";
import { App, Button, Checkbox, Input, Radio, Select } from "antd";
import { Film, Upload } from "lucide-react";
import { useParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";
import { remakeGet, remakePost } from "@/services/api/remake-fastai";

import { Crumbs, Notice, useRemakePage } from "./remake-shared";
import "./remake.css";

export default function RemakeManjuPage() {
    const { pid = "" } = useParams();
    const { message } = App.useApp();
    const page = useRemakePage(`/p/${pid}/manju`);
    const [picked, setPicked] = useState<number[] | null>(null);
    const [target, setTarget] = useState<"new" | "existing">("new");
    const [name, setName] = useState<string | null>(null);
    const [dramaId, setDramaId] = useState<string>("");
    const [position, setPosition] = useState("end");
    const [anchor, setAnchor] = useState<string>("");
    const [anchors, setAnchors] = useState<{ value: string; label: string }[]>([]);
    const [anchorHint, setAnchorHint] = useState("");
    const [withCast, setWithCast] = useState(true);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<any>(null);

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
    const dramas: any[] = d.dramas ?? [];
    const eps = picked ?? episodes.map((e) => e.n);

    const pickDrama = async (id: string) => {
        setDramaId(id);
        setAnchor("");
        setAnchors([]);
        setAnchorHint(id ? "正在读取分集…" : "");
        if (!id) return;
        try {
            const r = await remakeGet<{ episodes: Array<{ id: string; number: number; title?: string }> }>(`/p/${pid}/manju/episodes`, { drama: id });
            setAnchors(r.episodes.map((e) => ({ value: e.id, label: `第 ${e.number} 集${e.title ? `：${e.title}` : ""}` })));
            setAnchorHint(r.episodes.length ? "" : "这部漫剧还没有分集，只能追加到末尾");
        } catch (e) {
            setAnchorHint(`读取失败：${e instanceof Error ? e.message : String(e)}`);
        }
    };

    const submit = async () => {
        setBusy(true);
        try {
            const r = await remakePost<any>(`/p/${pid}/manju`, {
                episodes: eps,
                target,
                name: name ?? p.title,
                drama_id: dramaId,
                position,
                anchor_episode_id: anchor,
                with_cast: withCast ? "1" : "",
            });
            if (r?.result) setDone(r.result);
            else if (r?.msg) message.warning(r.msg);
        } catch (e) {
            message.error(e instanceof Error ? e.message : "导入失败");
        } finally {
            setBusy(false);
        }
    };

    if (done)
        return (
            <WorkspacePage>
                <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: "导入漫剧" }]} />
                <PageHeader
                    title="已导入漫剧"
                    description={`导入了 ${done.episodes} 集${done.cast ? `、${done.cast} 个人物` : ""}${done.scenes ? `、${done.scenes} 个场景` : ""}${done.props ? `、${done.props} 个道具` : ""}${done.images ? `，${done.images} 张参考图` : ""}。${done.bible ? "作品圣经（梗概、基调、画面规则、设定）直接用解析结果，漫剧不再重新提取。" : ""}`}
                />
                {done.warnings?.length ? (
                    <Notice tone="warning">
                        {done.warnings.map((w: string, i: number) => (
                            <div key={i}>{w}</div>
                        ))}
                    </Notice>
                ) : null}
                <p className="remake-small remake-muted">主站会按分镜原文逐镜转录成剧本；新建的漫剧先只跑文本，核对画风和模型后再开始生成。</p>
                <div className="remake-row">
                    {done.url ? (
                        <Button type="primary" icon={<Film size={14} />} href={done.url}>
                            打开这部漫剧
                        </Button>
                    ) : null}
                    <Button onClick={() => setDone(null)}>继续导入</Button>
                </div>
            </WorkspacePage>
        );

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: "导入漫剧" }]} />
            <PageHeader title="导入漫剧" description="把解析出的每集分镜（镜头、台词与说话人、景别、运镜、时长）原样放进漫剧，在那边继续生成参考图和视频。导入本身不调模型、不扣积分。" />
            {d.msg ? <Notice tone="warning">{d.msg}</Notice> : null}
            {d.error ? (
                <Notice tone="warning">{d.error}</Notice>
            ) : d.can_edit ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <section className="remake-panel">
                        <h2>选集</h2>
                        <Checkbox.Group value={eps} onChange={(v) => setPicked(v as number[])} options={episodes.map((e) => ({ value: e.n, label: `第 ${e.n} 集（${e.shots} 镜）` }))} />
                        <p className="remake-xs remake-faint" style={{ margin: 0 }}>
                            每集导入为漫剧的一集（分镜原文，主站直接转录）。
                        </p>
                    </section>
                    <section className="remake-panel">
                        <h2>放到哪里</h2>
                        <Radio.Group value={target} onChange={(e) => setTarget(e.target.value)}>
                            <Radio value="new">新建一部漫剧</Radio>
                            <Radio value="existing" disabled={!dramas.length}>
                                放进已有漫剧{!dramas.length ? "（还没有漫剧，或没读到）" : ""}
                            </Radio>
                        </Radio.Group>
                        {target === "new" ? (
                            <label className="remake-field" style={{ maxWidth: 360 }}>
                                <span>漫剧名称</span>
                                <Input maxLength={70} value={name ?? p.title} onChange={(e) => setName(e.target.value)} />
                            </label>
                        ) : (
                            <div className="remake-form-grid">
                                <label className="remake-field">
                                    <span>漫剧</span>
                                    <Select
                                        value={dramaId || undefined}
                                        placeholder="请选择"
                                        onChange={(v) => void pickDrama(v)}
                                        options={dramas.map((x) => ({ value: x.id, label: `${x.name}（${x.episode_count} 集${x.aspect_ratio ? ` · ${x.aspect_ratio}` : ""}）` }))}
                                    />
                                </label>
                                <label className="remake-field">
                                    <span>位置</span>
                                    <Select
                                        value={position}
                                        onChange={setPosition}
                                        options={[
                                            { value: "end", label: "追加到末尾" },
                                            { value: "before", label: "插到第 X 集之前" },
                                            { value: "after", label: "插到第 X 集之后" },
                                        ]}
                                    />
                                </label>
                                {position !== "end" ? (
                                    <label className="remake-field">
                                        <span>第 X 集</span>
                                        <Select value={anchor || undefined} onChange={setAnchor} options={anchors} placeholder="选择分集" />
                                        {anchorHint ? <span className="remake-hint">{anchorHint}</span> : null}
                                    </label>
                                ) : null}
                            </div>
                        )}
                        <p className="remake-xs remake-faint" style={{ margin: 0 }}>
                            新建的漫剧只建档、不开工（先只跑文本），核对画风和模型后再开始；插入已有漫剧时，后面的集号自动顺延。
                        </p>
                    </section>
                    <section className="remake-panel">
                        <Checkbox checked={withCast} onChange={(e) => setWithCast(e.target.checked)}>
                            同时导入人物（外貌、身份、性格、目标、人物关系）、场景、道具和参考图；新建时连同梗概、基调、画面规则作为作品圣经，放进已有漫剧时同名设定跳过
                        </Checkbox>
                        <div>
                            <Button type="primary" icon={<Upload size={14} />} loading={busy} disabled={!eps.length || (target === "existing" && (!dramaId || (position !== "end" && !anchor)))} onClick={() => void submit()}>
                                导入
                            </Button>
                        </div>
                    </section>
                </div>
            ) : (
                <Notice>这部剧是导入的数据包，网页上只读，不能从这里导入漫剧。</Notice>
            )}
        </WorkspacePage>
    );
}

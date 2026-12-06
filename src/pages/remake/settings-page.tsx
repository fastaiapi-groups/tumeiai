/** tumeiai: 视频复刻 · 设置（管理员）：抄写、解析、成片、重绘用的模型和参数，任务与文件存储。
 * 模型只在这里选；没有接入地址、Key 和直连开关：解析走系统配好的 new-api 中转，生成视频、重绘、复刻走主站官方渠道（按提交人积分扣费）。 */
import { useEffect, useState, type ReactNode } from "react";
import { Button, Checkbox, InputNumber, Select } from "antd";
import { Check } from "lucide-react";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";
import { ModelPicker } from "@/components/model-picker";
import { decodeChannelModel, encodeChannelModel } from "@/stores/config-model-options";

import { Crumbs, Notice, RemakeModelPicker, useOfficialConfig, useRemakeAction, useRemakePage } from "./remake-shared";
import "./remake.css";

const BOOLS = ["global_skeleton", "unit_visual_focus", "unit_visual_observation", "unit_cut_sampling", "unit_keyframes", "produce_generate_audio", "segment_review", "clean_output_text"];
const FIELDS = [
    "transcribe_model",
    "transcribe_fps",
    "transcribe_thinking",
    "default_model",
    "thinking",
    "global_resolution",
    "global_processing",
    "unit_resolution",
    "unit_fps",
    "cut_sensitivity",
    "produce_model",
    "produce_channel_id",
    "produce_resolution",
    "style_keyframe_model",
    "video_model",
    "image_concurrency",
    "review_retries",
    "video_concurrency",
    "job_concurrency",
    "media_keep_local_days",
];

export default function RemakeSettingsPage() {
    const page = useRemakePage("/settings");
    const config = useOfficialConfig();
    const { run, pending } = useRemakeAction();
    const [s, setS] = useState<Record<string, any> | null>(null);
    useEffect(() => {
        if (page.data?.s) setS({ ...page.data.s });
    }, [page.data]);

    if (page.isLoading || (page.data && !s))
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取设置" />
            </WorkspacePage>
        );
    if (page.isError || !page.data || !s)
        return (
            <WorkspacePage>
                <WorkspaceErrorState description={page.error instanceof Error ? page.error.message : "设置暂时无法读取（只有管理员能改）。"} onRetry={() => void page.refetch()} />
            </WorkspacePage>
        );
    const d = page.data;
    const set = (k: string) => (v: any) => setS({ ...s, [k]: v });
    const opts = (o: Record<string, string>) => Object.entries(o ?? {}).map(([value, label]) => ({ value, label }));
    const check = (k: string, label: ReactNode, disabled = false) => (
        <Checkbox checked={!!s[k]} disabled={disabled} onChange={(e) => set(k)(e.target.checked)}>
            <span className="remake-small">{label}</span>
        </Checkbox>
    );
    const field = (label: string, el: ReactNode, hint?: ReactNode) => (
        <label className="remake-field">
            <span>{label}</span>
            {el}
            {hint ? <span className="remake-hint">{hint}</span> : null}
        </label>
    );
    const num = (k: string, min: number, max: number, step = 1) => <InputNumber style={{ width: "100%" }} value={s[k]} min={min} max={max} step={step} onChange={set(k)} />;
    const produceValue = s.produce_model ? (s.produce_channel_id ? encodeChannelModel(s.produce_channel_id, s.produce_model) : s.produce_model) : undefined;

    const save = () => {
        const body: Record<string, any> = {};
        for (const k of FIELDS) body[k] = s[k] ?? "";
        for (const k of BOOLS) body[k] = !!s[k];
        return run("/settings", body, true);
    };

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: "设置" }]} />
            <PageHeader
                title="设置"
                description="视频复刻用的模型和参数，只有管理员能改。解析走系统配好的中转；生成视频、重绘和复刻走主站官方渠道，按提交人的积分扣费。"
                actions={
                    <Button type="primary" icon={<Check size={16} />} loading={pending} onClick={() => void save()}>
                        保存设置
                    </Button>
                }
            />
            {Object.keys(d.problems ?? {}).length ? (
                <Notice tone="warning">
                    <b>settings.json 里有设置不合法，下面先显示默认值</b>
                    {Object.entries(d.problems).map(([k, v]) => (
                        <div key={k} className="remake-small">
                            {k === "*" ? "整个文件" : k}：{String(v)}
                        </div>
                    ))}
                </Notice>
            ) : null}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <section className="remake-panel">
                    <h2>台词</h2>
                    <p className="remake-small remake-muted" style={{ margin: 0 }}>
                        台词原文一律来自模型逐条抄写的画面字幕，解析时只能按编号引用、不能改字。抄写固定用高分辨率看视频。
                    </p>
                    <div className="remake-form-grid">
                        <div className="remake-field">
                            <span>抄写模型</span>
                            <RemakeModelPicker capability="text" value={s.transcribe_model} onChange={set("transcribe_model")} placeholder="选择抄写模型" />
                        </div>
                        {field("抄写帧率（每秒）", num("transcribe_fps", 0.1, 24, 0.1), "字幕通常停留一秒以上，2 帧足够")}
                        {field("抄写思考强度", <Select value={s.transcribe_thinking} onChange={set("transcribe_thinking")} options={opts(d.thinking)} />)}
                    </div>
                </section>

                <section className="remake-panel">
                    <h2>解析</h2>
                    <div className="remake-form-grid">
                        <div className="remake-field">
                            <span>解析模型</span>
                            <RemakeModelPicker capability="text" value={s.default_model} onChange={set("default_model")} placeholder="选择解析模型" />
                            <span className="remake-hint">全片解析、分集解析、合并校对都用它（默认 gemini-3.8-flash）</span>
                        </div>
                        {field("思考强度", <Select value={s.thinking} onChange={set("thinking")} options={opts(d.thinking)} />, "全片解析、分集解析、合并校对都用它")}
                    </div>
                    <h3>全片解析</h3>
                    <div className="remake-form-grid">
                        {field("视频分辨率", <Select value={s.global_resolution} onChange={set("global_resolution")} options={opts(d.resolutions)} />)}
                        {field("处理方式", <Select value={s.global_processing} onChange={set("global_processing")} options={opts(d.processing)} />)}
                    </div>
                    {d.has_skeleton ? check("global_skeleton", "看完视频后接着做一次骨架解析（只发文字）") : null}
                    <h3>分集解析</h3>
                    {check("unit_visual_focus", "画面优先解析")}
                    {check("unit_visual_observation", "逐镜独立观察画面（额外计费）")}
                    <div className="remake-form-grid">
                        {field("视频分辨率", <Select value={s.unit_resolution} onChange={set("unit_resolution")} options={opts(d.resolutions)} />)}
                        {field("帧率（每秒）", num("unit_fps", 0.1, 24, 0.1))}
                        {field(
                            "镜头切点灵敏度",
                            <Select
                                value={s.cut_sensitivity}
                                onChange={set("cut_sensitivity")}
                                options={[
                                    { value: "high", label: "高（推荐）" },
                                    { value: "standard", label: "标准" },
                                ]}
                            />,
                        )}
                    </div>
                    {check("unit_cut_sampling", "短镜头自动增加采样")}
                    {d.has_keyframes ? check("unit_keyframes", "附上每个镜头的关键帧截图（按切点编号标注），给模型判断景别和画面") : null}
                </section>

                <section className="remake-panel">
                    <h2>成片（按分镜生成视频）</h2>
                    <div className="remake-form-grid">
                        <div className="remake-field">
                            <span>视频模型</span>
                            <ModelPicker
                                config={config}
                                value={produceValue}
                                capability="video"
                                variant="creation"
                                className="remake-model-picker"
                                placeholder="选择视频模型"
                                onChange={(v) => {
                                    const x = decodeChannelModel(v);
                                    setS({ ...s, produce_model: x?.model ?? v, produce_channel_id: x?.channelId ?? "" });
                                }}
                            />
                        </div>
                        {field("分辨率", <Select value={s.produce_resolution} onChange={set("produce_resolution")} options={["480p", "608p", "720p", "768p", "1080p", "1088p"].map((r) => ({ value: r, label: r }))} />)}
                    </div>
                    {check("produce_generate_audio", "生成声音（台词按原文配音）")}
                </section>

                <section className="remake-panel">
                    <h2>重绘与忠实复刻</h2>
                    <p className="remake-small remake-muted" style={{ margin: 0 }}>
                        参考帧、动作参考和风格图用主站的素材上传，生成任务也走主站官方渠道。
                    </p>
                    <div className="remake-form-grid">
                        <div className="remake-field">
                            <span>视频模型</span>
                            <RemakeModelPicker capability="video" value={s.video_model} onChange={set("video_model")} />
                        </div>
                        <div className="remake-field">
                            <span>画风首帧模型</span>
                            <RemakeModelPicker capability="image" value={s.style_keyframe_model || undefined} onChange={set("style_keyframe_model")} placeholder="不重画" />
                            {s.style_keyframe_model ? (
                                <Button size="small" type="link" style={{ padding: 0, alignSelf: "flex-start" }} onClick={() => set("style_keyframe_model")("")}>
                                    不重画首帧
                                </Button>
                            ) : null}
                        </div>
                        {field("绘图并发数", num("image_concurrency", 1, 16))}
                        {field("视频并发数", num("video_concurrency", 1, 16))}
                        {field("审片不合格最多重生成", num("review_retries", 0, 3))}
                    </div>
                    {check("segment_review", "逐段审片：每段出片后对照景别、人数看一遍，明显不符就重生成")}
                    {check("clean_output_text", "成片文字清理：识别字幕等后期叠加文字，有就模糊掉")}
                </section>

                <section className="remake-panel">
                    <h2>任务与文件存储</h2>
                    <div className="remake-form-grid">
                        {field("任务并发数", num("job_concurrency", 1, 8), "重启服务后生效")}
                        {field("本机保留天数", num("media_keep_local_days", 0, 365), "已传到文件存储的作品，这么多天没动过就清掉本机副本；0 表示一直留在本机")}
                    </div>
                    <p className="remake-small remake-muted" style={{ margin: 0 }}>
                        {d.storage?.enabled ? `作品的视频和图片存到文件存储：${d.storage.provider} ${d.storage.bucket}，目录 ${d.storage.prefix}。` : `没有用文件存储，作品的视频和图片只存在本机：${d.storage?.reason ?? ""}。`}
                    </p>
                </section>
            </div>
        </WorkspacePage>
    );
}

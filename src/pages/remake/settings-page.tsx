/** tumeiai: 视频复刻 · 设置（管理员）：模型接入、台词、解析、成片、素材、任务、文件存储。对应 drama 的 settings.html。 */
import { useEffect, useState, type ReactNode } from "react";
import { App, Button, Checkbox, Input, InputNumber, Select } from "antd";
import { Check, RefreshCw } from "lucide-react";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";
import { ModelPicker } from "@/components/model-picker";
import { remakePost } from "@/services/api/remake-fastai";
import { decodeChannelModel, encodeChannelModel } from "@/stores/config-model-options";
import { useEffectiveConfig } from "@/stores/use-config-store";

import { Crumbs, Notice, Pill, RemakeModelPicker, useRemakeAction, useRemakePage } from "./remake-shared";
import "./remake.css";

const BOOLS = ["direct_api", "official_fallback", "low_cost", "global_skeleton", "unit_visual_focus", "unit_visual_observation", "unit_cut_sampling", "unit_keyframes", "produce_direct_api", "produce_generate_audio", "segment_review", "clean_output_text"];
const FIELDS = [
    "gemini_provider",
    "aistudio_base_url",
    "qwen_base_url",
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
    "platform_base_url",
    "media_upload_base_url",
    "style_keyframe_model",
    "image_base_url",
    "image_concurrency",
    "review_retries",
    "video_concurrency",
    "job_concurrency",
    "media_keep_local_days",
];

export default function RemakeSettingsPage() {
    const page = useRemakePage("/settings");
    const config = useEffectiveConfig();
    const { message } = App.useApp();
    const { run, pending } = useRemakeAction();
    const [s, setS] = useState<Record<string, any> | null>(null);
    const [keys, setKeys] = useState({ api_key: "", qwen_api_key: "", image_api_key: "" });
    const [test, setTest] = useState<any>(null);
    const [testing, setTesting] = useState(false);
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
    const proxy = s.gemini_provider === "aistudio2api";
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
    const text = (k: string, placeholder?: string) => <Input value={s[k] ?? ""} placeholder={placeholder} onChange={(e) => set(k)(e.target.value)} />;
    const num = (k: string, min: number, max: number, step = 1) => <InputNumber style={{ width: "100%" }} value={s[k]} min={min} max={max} step={step} onChange={set(k)} />;
    const produceValue = s.produce_model ? (s.produce_channel_id ? encodeChannelModel(s.produce_channel_id, s.produce_model) : s.produce_model) : undefined;

    const save = () => {
        const body: Record<string, any> = { media_upload_form: "1" };
        for (const k of FIELDS) body[k] = s[k] ?? "";
        for (const k of BOOLS) body[k] = !!s[k];
        for (const [k, v] of Object.entries(keys)) if (v) body[k] = v;
        return run("/settings", body, true).then(() => setKeys({ api_key: "", qwen_api_key: "", image_api_key: "" }));
    };
    const runTest = async (path: string) => {
        setTesting(true);
        setTest(null);
        try {
            setTest(await remakePost<any>(path));
        } catch (e) {
            message.error(e instanceof Error ? e.message : "检查失败");
        } finally {
            setTesting(false);
        }
    };

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: "设置" }]} />
            <PageHeader
                title="设置"
                description="视频复刻（drama 子服务）的系统设置，只有管理员能改。"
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
                    <h2>模型接入</h2>
                    {check("direct_api", "解析直连 API（不走主站、不扣主站积分）")}
                    <p className="remake-small remake-muted" style={{ margin: 0 }}>
                        管抄写、全片解析、分集解析、合并校对。默认关：都调主站的模型，按提交人自己的主站积分扣费，可选的解析模型来自主站模型目录（打开了视频识别的文本模型）。打开后改用下面的 Gemini 官方 / AIStudio2API 线路，不扣主站积分。
                    </p>
                    <div className="remake-form-grid">
                        {field(
                            "接入方式",
                            <Select
                                value={s.gemini_provider}
                                onChange={set("gemini_provider")}
                                options={[
                                    { value: "official", label: "官方 Gemini API" },
                                    { value: "aistudio2api", label: "AIStudio2API" },
                                ]}
                            />,
                            "两种入口的地址和 Key 分开保存，切换后保存即生效。",
                        )}
                        {field(
                            proxy ? "AIStudio2API 代理 Key" : "Gemini API Key",
                            <Input.Password value={keys.api_key} autoComplete="off" placeholder={`留空表示不改（现在：${proxy ? d.proxy_masked : d.masked}）`} onChange={(e) => setKeys({ ...keys, api_key: e.target.value })} />,
                        )}
                        {proxy ? field("AIStudio2API 服务地址", text("aistudio_base_url", "http://new-api:3000"), "服务根地址，不加 /v1 或 /v1beta。") : null}
                    </div>
                    {check("official_fallback", "中转不可用时临时改用官方 Key")}
                    <div className="remake-row">
                        <Button size="small" icon={<RefreshCw size={14} />} loading={testing} onClick={() => void runTest("/settings/test")}>
                            检查模型列表
                        </Button>
                        <Button size="small" icon={<Check size={14} />} loading={testing} onClick={() => void runTest("/settings/test-generation")}>
                            验证实际生成
                        </Button>
                        <span className="remake-hint">请先保存设置。验证实际生成会消耗额度（最多 1024 输出 token）。</span>
                    </div>
                    {test ? (
                        <Notice tone={test.ok ? "success" : "danger"}>
                            {test.ok ? (test.generation ? `实际生成成功：${test.model} 已返回有效的结构化结果` : `模型列表读取成功：列出 ${test.models?.length ?? 0} 个模型`) : `${test.generation ? "实际生成失败" : "模型列表读取失败"}：${test.error}`}
                            {test.ok && !test.generation ? (
                                <div className="remake-row" style={{ marginTop: 6 }}>
                                    {(test.targets ?? []).map(([name, listed]: [string, boolean]) => (
                                        <Pill key={name} tone={listed ? "success" : "warning"}>
                                            {name} {listed ? "已列出" : "未列出"}
                                        </Pill>
                                    ))}
                                </div>
                            ) : null}
                        </Notice>
                    ) : null}
                    <h3>千问（Qwen）</h3>
                    <div className="remake-form-grid">
                        {field("千问服务地址", text("qwen_base_url", "https://api.tumeiapi.com"), "服务根地址，不加 /v1。")}
                        {field("千问 API Key", <Input.Password value={keys.qwen_api_key} autoComplete="off" placeholder={`留空表示不改（现在：${d.qwen_masked}）`} onChange={(e) => setKeys({ ...keys, qwen_api_key: e.target.value })} />)}
                    </div>
                </section>

                <section className="remake-panel">
                    <h2>台词</h2>
                    <p className="remake-small remake-muted" style={{ margin: 0 }}>
                        台词原文一律来自模型逐条抄写的画面字幕，解析时只能按编号引用、不能改字。抄写固定用高分辨率看视频。
                    </p>
                    <div className="remake-form-grid">
                        <div className="remake-field">
                            <span>抄写模型</span>
                            <RemakeModelPicker value={s.transcribe_model} onChange={set("transcribe_model")} />
                        </div>
                        {field("抄写帧率（每秒）", num("transcribe_fps", 0.1, 24, 0.1), "字幕通常停留一秒以上，2 帧足够")}
                        {field("抄写思考强度", <Select value={s.transcribe_thinking} onChange={set("transcribe_thinking")} options={opts(d.thinking)} />)}
                    </div>
                </section>

                <section className="remake-panel">
                    <h2>解析</h2>
                    <div className="remake-form-grid">
                        <div className="remake-field">
                            <span>默认模型</span>
                            <RemakeModelPicker value={s.default_model} onChange={set("default_model")} />
                            <span className="remake-hint">新建作品时默认用它</span>
                        </div>
                        {field("思考强度", <Select value={s.thinking} onChange={set("thinking")} options={opts(d.thinking)} />, "全片解析、分集解析、合并校对都用它")}
                    </div>
                    {check("low_cost", "低成本模式：官方 Gemini 调用走批量接口，价格五折", proxy)}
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
                    <p className="remake-small remake-muted" style={{ margin: 0 }}>
                        默认走主站的视频模型，按用户自己的积分扣费；打开「生成视频直连 API」才改用「忠实复刻」页保存的视频服务地址和 Key。用户在生成视频页还可以按次换模型，这里是默认值。
                    </p>
                    {check("produce_direct_api", "生成视频直连 API（不扣主站积分）")}
                    <div className="remake-form-grid">
                        <div className="remake-field">
                            <span>默认视频模型</span>
                            {s.produce_direct_api ? (
                                text("produce_model")
                            ) : (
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
                            )}
                        </div>
                        {field("分辨率", <Select value={s.produce_resolution} onChange={set("produce_resolution")} options={["480p", "608p", "720p", "768p", "1080p", "1088p"].map((r) => ({ value: r, label: r }))} />)}
                        {field("主站后端地址", text("platform_base_url"), "和主站同机部署时用内网 http://backend:8080")}
                    </div>
                    {check("produce_generate_audio", "生成声音（台词按原文配音）")}
                </section>

                <section className="remake-panel">
                    <h2>视频生成素材（重绘）</h2>
                    <div className="remake-form-grid">
                        {field("参考素材上传地址", text("media_upload_base_url", "留空则用临时隧道"), "服务根地址，不加 /v1")}
                        {field("画风首帧模型", text("style_keyframe_model", "留空不重画"))}
                        {field("绘图服务地址", text("image_base_url"), "OpenAI 格式，填根地址，不加 /v1")}
                        {field("绘图 API Key", <Input.Password value={keys.image_api_key} autoComplete="off" placeholder={`留空表示不改（现在：${d.image_masked}）`} onChange={(e) => setKeys({ ...keys, image_api_key: e.target.value })} />)}
                        {field("绘图并发数", num("image_concurrency", 1, 16))}
                        {field("审片不合格最多重生成", num("review_retries", 0, 3))}
                        {field("视频并发数", num("video_concurrency", 1, 16))}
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

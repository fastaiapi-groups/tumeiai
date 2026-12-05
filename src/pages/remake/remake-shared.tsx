/**
 * tumeiai: 视频复刻（drama 子服务）各页面共用：数据读取、提交后跳转、任务列表、流程条、解析模型选择、格式化。
 * 字段和 drama 原网页模板一致（见 drama-service/app/web/templates/），这里只换成 React + Ant Design。
 */
import { useCallback, useMemo, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Progress, Tag as AntTag, type TagProps } from "antd";
import { Check, ChevronRight, X } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { ModelPicker } from "@/components/model-picker";
import type { ModelRequirements } from "@/lib/model-selection";
import { encodeChannelModel, modelOptionName } from "@/stores/config-model-options";
import { useEffectiveConfig, type AiConfig, type ModelChannel } from "@/stores/use-config-store";
import { cancelRemakeJob, remakeGet, remakeMeta, remakeModels, remakePost, remakeRoute, type RemakeData, type RemakeFormValue, type RemakeJob } from "@/services/api/remake-fastai";

// ---------- 数据 ----------

export function useRemakeMeta() {
    return useQuery({ queryKey: ["remake", "meta"], queryFn: ({ signal }) => remakeMeta(signal), staleTime: 3_600_000 });
}

export function useRemakeModels() {
    return useQuery({ queryKey: ["remake", "models"], queryFn: ({ signal }) => remakeModels(signal), staleTime: 60_000 });
}

/** 一个 drama 页面的数据；active 为真（有任务在跑）时定时刷新。 */
export function useRemakePage(path: string, params?: Record<string, string | number | undefined | null>, options?: { poll?: (data: RemakeData | undefined) => boolean; enabled?: boolean }) {
    return useQuery({
        queryKey: ["remake", "page", path, params ?? {}],
        queryFn: ({ signal }) => remakeGet(path, params, signal),
        enabled: options?.enabled ?? true,
        refetchInterval: (q) => (options?.poll?.(q.state.data) ? 4_000 : false),
    });
}

export function hasActiveJobs(data?: RemakeData) {
    const list: RemakeJob[] = data?.job_list ?? [];
    return list.some((j) => j.status === "queued" || j.status === "running");
}

/** 提交表单：成功后提示 msg；跳转地址和当前页不同就跳过去，相同就刷新数据。 */
export function useRemakeAction() {
    const { message } = App.useApp();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const mutation = useMutation({
        mutationFn: ({ path, data }: { path: string; data?: Record<string, RemakeFormValue>; stay?: boolean }) => remakePost(path, data),
        onSuccess: (r, vars) => {
            if (r.msg) message.success(r.msg);
            const target = remakeRoute(r.redirect);
            const here = window.location.pathname + window.location.search;
            void queryClient.invalidateQueries({ queryKey: ["remake"] });
            if (!vars.stay && target !== here && !(r.redirect ?? "").includes("msg=")) navigate(target);
            else if (!vars.stay && target.split("?")[0] !== window.location.pathname) navigate(target);
        },
        onError: (e) => message.error(e instanceof Error ? e.message : "操作失败"),
    });
    const run = useCallback((path: string, data?: Record<string, RemakeFormValue>, stay = false) => mutation.mutateAsync({ path, data, stay }), [mutation]);
    return { run, pending: mutation.isPending };
}

// ---------- 格式化（对应 drama 模板过滤器） ----------

export function shortModel(m?: string | null) {
    if (!m) return "—";
    return m.replace(/^gemini-/, "").replace(/-preview$/, "");
}

export function money(usd?: number | null) {
    if (usd === null || usd === undefined) return "—";
    return usd < 0.01 && usd > 0 ? `$${usd.toFixed(4)}` : `$${usd.toFixed(usd < 1 ? 4 : 2)}`;
}

export function dur(s?: number | null) {
    if (s === null || s === undefined || Number.isNaN(s)) return "—";
    const m = Math.floor(s / 60);
    const sec = Math.round(s - m * 60);
    return m ? `${m}分${sec}秒` : `${sec}秒`;
}

export function mmss(t?: number | null) {
    if (t === null || t === undefined) return "";
    const m = Math.floor(t / 60);
    return `${m}:${(t - m * 60).toFixed(1).padStart(4, "0")}`;
}

export function when(iso?: string | null) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return "刚刚";
    if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
    return d.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function unitWord(form?: string) {
    return form === "film" ? "段" : "集";
}

/** drama 接口给的站内地址（/api/drama/v1/...）原样可用；作品帧截图等模板里拼的地址在这里补前缀。 */
export function remakeFile(path: string) {
    return `/api/drama/v1${path}`;
}

// ---------- 小组件 ----------

export function Crumbs({ items }: { items: Array<{ label: string; to?: string }> }) {
    return (
        <nav className="remake-crumbs" aria-label="位置">
            <Link to="/remake">视频复刻</Link>
            {items.map((it, i) => (
                <span key={i} className="remake-crumb">
                    <ChevronRight size={12} aria-hidden />
                    {it.to ? <Link to={it.to}>{it.label}</Link> : <span>{it.label}</span>}
                </span>
            ))}
        </nav>
    );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warning" | "danger" | "success"; children: ReactNode }) {
    return <div className={`remake-notice is-${tone}`}>{children}</div>;
}

/** 站点主题下 antd 无颜色标签的底色会解析成黑色，这里统一用描边样式并补上底色（见 remake.css 的 .remake-tag）。 */
export function Tag(props: TagProps) {
    const plain = !props.color || props.color === "default";
    return <AntTag variant="outlined" {...props} className={`${plain ? "remake-tag " : ""}${props.className ?? ""}`} />;
}

const TONE: Record<string, string> = { success: "success", accent: "processing", warning: "warning", danger: "error", neutral: "default" };
export function Pill({ tone = "neutral", children }: { tone?: string; children: ReactNode }) {
    return <Tag color={TONE[tone] ?? "default"}>{children}</Tag>;
}

const JOB_TONE: Record<string, string> = { queued: "neutral", running: "accent", succeeded: "success", failed: "danger", canceled: "warning" };

export function JobList({ jobs, unit = "集", pid }: { jobs: RemakeJob[]; unit?: string; pid?: string }) {
    const { message, modal } = App.useApp();
    const queryClient = useQueryClient();
    const meta = useRemakeMeta().data;
    const cancel = (j: RemakeJob) =>
        modal.confirm({
            title: "取消这个任务？",
            okText: "取消任务",
            cancelText: "不取消",
            onOk: async () => {
                try {
                    await cancelRemakeJob(j.id);
                    message.success("已请求取消");
                    void queryClient.invalidateQueries({ queryKey: ["remake"] });
                } catch (e) {
                    message.error(e instanceof Error ? e.message : "取消失败");
                }
            },
        });
    if (!jobs.length) return <div className="remake-empty">还没有任务</div>;
    return (
        <div className="remake-jobs">
            {jobs.map((j) => (
                <div className="remake-job" key={j.id}>
                    <div className="remake-job-head">
                        <span className="remake-job-title">
                            {j.kind_label || meta?.job_kinds[j.kind] || j.kind}
                            {j.params?.episode ? (
                                <>
                                    {" · "}
                                    {j.project_id ? (
                                        <Link to={`/remake/${j.project_id}/units/${j.params.episode}${j.kind === "analyze_unit" ? "/runs" : ""}`}>
                                            第 {j.params.episode} {unit}
                                        </Link>
                                    ) : (
                                        `第 ${j.params.episode} ${unit}`
                                    )}
                                </>
                            ) : null}
                            {j.kind === "analyze_units" && j.params?.episodes ? ` · ${j.params.episodes.length} ${unit}` : null}
                        </span>
                        <Pill tone={JOB_TONE[j.status]}>{meta?.job_status[j.status] ?? j.status}</Pill>
                        {j.cancel_requested && j.status === "running" ? <Pill tone="warning">已请求取消，等它退出</Pill> : null}
                        {j.params?.model ? <Tag>{shortModel(String(j.params.model))}</Tag> : null}
                        <span className="remake-muted remake-xs">{when(j.created_at)}</span>
                        {(j.status === "queued" || j.status === "running") && !j.cancel_requested ? (
                            <Button size="small" type="text" onClick={() => cancel(j)}>
                                取消
                            </Button>
                        ) : null}
                        {j.status === "succeeded" && j.result?.project_id && j.result.project_id !== pid ? (
                            <Link className="remake-link" to={`/remake/${String(j.result.project_id)}`}>
                                打开作品
                            </Link>
                        ) : null}
                    </div>
                    {j.status === "running" || j.summary || (j.message && j.status !== "failed") ? (
                        <div className="remake-job-msg">
                            {j.status === "running" ? <Progress percent={Math.round((j.progress || 0) * 100)} size="small" className="remake-job-progress" /> : null}
                            <span>{j.summary || j.message}</span>
                        </div>
                    ) : null}
                    {j.status === "failed" ? (
                        <details className="remake-job-error">
                            <summary>{j.message || "失败"}</summary>
                            <pre>{j.error}</pre>
                        </details>
                    ) : null}
                </div>
            ))}
        </div>
    );
}

export type RemakeStep = { key: string; name: string; state: string; detail?: string; href?: string };
export function PipelineSteps({ steps }: { steps: RemakeStep[] }) {
    const navigate = useNavigate();
    return (
        <ol className="remake-steps" aria-label="流程">
            {steps.map((s, i) => {
                const label = s.state === "running" ? `运行中 ${s.detail ?? ""}` : s.state === "queued" ? "排队中" : s.state === "failed" ? "失败" : s.detail || (s.state === "done" ? "已完成" : s.state === "skip" ? "跳过" : "未开始");
                const to = s.href ? remakeRoute(s.href) : null;
                return (
                    <li key={s.key} className={`remake-step is-${s.state}${to ? " is-link" : ""}`} onClick={to ? () => navigate(to) : undefined}>
                        <span className="remake-step-mark">{s.state === "done" ? <Check size={14} /> : s.state === "failed" ? <X size={14} /> : i + 1}</span>
                        <span>
                            <span className="remake-step-name">{s.name}</span>
                            <span className="remake-step-detail">{label}</span>
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}

// ---------- 解析模型选择（通用 ModelPicker） ----------

const DIRECT_CHANNEL = "remake-direct";
const VIDEO_INPUT: ModelRequirements = { capability: "text", input: { textCount: 1, imageCount: 0, videoCount: 1, audioCount: 0, characterCount: 0 } };

/**
 * 抄写、解析用的模型选择：沿用创作端通用的 ModelPicker。只有能看视频的文本模型能做解析：
 * - 解析走主站：用当前用户的主站模型目录，按「要能输入 1 个视频」筛（主站模型能力里没开视频识别的置灰并写原因）；
 * - 解析直连：主站目录里没有这些模型，用 drama 给的名单拼一个虚拟渠道交给 ModelPicker（都能看视频）。
 * 值始终是纯模型名（drama 后端按模型名校验，不能看视频的明确报错）。
 */
export function RemakeModelPicker({ value, onChange, className, size }: { value?: string; onChange: (model: string) => void; className?: string; size?: "sm" | "md" }) {
    const effective = useEffectiveConfig();
    const models = useRemakeModels().data;
    const direct = models?.route === "direct";
    const names = useMemo(() => (models?.analysis ?? []).map((m) => m.model), [models]);
    const config: AiConfig = useMemo(() => {
        if (!direct) return effective;
        const channel = {
            id: DIRECT_CHANNEL,
            name: "解析直连",
            baseUrl: "",
            apiKey: "",
            apiFormat: "openai",
            interfaceType: "chat-completion",
            scope: "user",
            enabled: true,
            models: names,
            capabilities: ["text"],
            modelCosts: names.map((model) => ({ model, capability: "text", protocol: "chat-completion", billingMode: "token", unitPriceMicrocredits: 0, capabilityConfig: { version: 1, text: { references: { maxVideos: 1, maxImages: 100 } } } })),
        } as unknown as ModelChannel;
        return { ...effective, channels: [channel] } as AiConfig;
    }, [direct, effective, names]);
    const encoded = value ? (direct ? encodeChannelModel(DIRECT_CHANNEL, value) : (findEncoded(effective, value) ?? value)) : undefined;
    return (
        <ModelPicker
            config={config}
            value={encoded}
            capability="text"
            requirements={VIDEO_INPUT}
            variant="creation"
            showSelectedPrice={!direct}
            showOptionPrices={!direct}
            className={`remake-model-picker${size === "sm" ? " is-sm" : ""}${className ? ` ${className}` : ""}`}
            placeholder="选择解析模型"
            onChange={(m) => onChange(modelOptionName(m))}
        />
    );
}

function findEncoded(config: AiConfig, model: string) {
    for (const ch of config.channels) if (ch.models.includes(model)) return encodeChannelModel(ch.id, model);
    return undefined;
}

/** 时间码 1:05.2（drama 的 tc 过滤器）。 */
export function tc(t?: number | null) {
    if (t === null || t === undefined) return "—";
    return mmss(Number(t));
}

/** 枚举值 → 中文（drama 的 label 过滤器）。 */
export function useLabel() {
    const meta = useRemakeMeta().data;
    return useCallback((v: unknown, kind: string) => (v === null || v === undefined ? "—" : (meta?.enum_labels?.[kind]?.[String(v)] ?? String(v))), [meta]);
}

// fastai: 批量转绘——一次导入多个视频，每个视频一个任务，自动排队跑完整流程（设计见 docs/content/docs/backend/fastai-manju-batch.mdx）。
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Checkbox, Input, InputNumber, Radio, Select, Switch } from "antd";
import { Download, FolderOpen } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";

import { FastaiAdminAllProjects } from "@/components/layout/fastai-admin-view";
import { FastaiTutorialLink } from "@/components/layout/fastai-tutorial-link"; // fastai: 视频教程
import { PaginationBar } from "@/components/layout/workspace-page";
import { AppDrawer } from "@/components/ui/product/app-drawer";
import { RedrawLibraryDrawer } from "@/pages/redraw/fastai-redraw-library-drawer";
import { DRAMA_STYLES } from "@/lib/drama/drama-styles";
import type { DramaCapability, DramaModelChoice, DramaModelOption } from "@/services/api/drama";
import {
    createManjuBatch,
    deleteManjuBatchProject,
    getManjuBatchArchive,
    getManjuBatchModels,
    getManjuBatchQueue,
    pauseManjuBatch,
    raiseManjuBatchCostCap,
    removeManjuBatchItem,
    resumeManjuBatch,
    retryFailedManjuBatch,
    retryManjuBatchItem,
    retryManjuBatchItemOnRedraw,
    unlockManjuBatch,
    type ManjuBatchItem,
    type ManjuBatchModelCatalog,
    type ManjuBatchQueue,
    type ManjuBatchSettings,
} from "@/services/api/manju-batch-fastai";
import { getRedrawAccess } from "@/services/api/redraw-fastai";
import { resourceFileUrl, uploadResourceFile } from "@/services/api/resources";
import { stageDeviceResources, unavailableDeviceResources } from "@/services/fastai-native/bootstrap";

import { FastaiCostCapModal } from "./fastai-cost-cap-modal";
import { FastaiRedrawJianyingModal } from "./fastai-redraw-jianying-modal";
import { formatElapsed, useShowStageTime, useSinceUpdate } from "./fastai-stage-time";
import "./fastai-manju-batch.css";

const QUEUE_KEY = ["manju-batch-fastai", "queue"];
const MODELS_KEY = ["manju-batch-fastai", "models"];
const MODEL_FIELDS: { capability: DramaCapability; label: string; empty: string }[] = [
    { capability: "video", label: "视频模型", empty: "没有支持尾帧续接和该比例的视频模型" },
    { capability: "image", label: "图片模型", empty: "没有可用的图片模型" },
    { capability: "text", label: "文本模型（需能看视频）", empty: "没有能识别视频的文本模型" },
];

function modelKey(choice?: DramaModelChoice) {
    if (!choice) return "";
    return choice.logicalModelId ? `l:${choice.logicalModelId}` : `c:${choice.channelId}:${choice.modelKey}`;
}

/** 显示名与型号不同时带上型号（如「MiniMax H3（minimax-h3-xs）」），后面接价格说明。 */
function modelOptionLabel(option: DramaModelOption) {
    const key = option.choice.modelKey;
    const name = key && key !== option.label ? `${option.label}（${key}）` : option.label;
    return option.priceLabel ? `${name} · ${option.priceLabel}` : name;
}

/** 用户选过且仍可用的优先，其次后端给的默认（已避开强制参考图的），换了成片比例都不合适时取第一个。 */
function effectiveModel(catalog: ManjuBatchModelCatalog | undefined, capability: DramaCapability, ratio: string, picked?: string): DramaModelOption | undefined {
    const options = (catalog?.options[capability] ?? []).filter((option) => capability !== "video" || option.videoRatios?.includes(ratio));
    const find = (key: string) => (key ? options.find((option) => modelKey(option.choice) === key) : undefined);
    return find(picked ?? "") ?? find(modelKey(catalog?.defaults[capability])) ?? options[0];
}
const ARCHIVE_KEY = ["manju-batch-fastai", "archive"];

const REGIONS = ["东亚", "中国", "北美", "欧洲大陆", "东南亚", "中东及北非", "拉丁美洲", "南亚", "非洲"];
const LANGUAGES = ["中文普通话", "粤语", "英语", "日语", "韩语", "西班牙语", "葡萄牙语", "印尼语", "泰语", "越南语", "阿拉伯语"];
const RATIOS: ManjuBatchSettings["aspectRatio"][] = ["9:16", "16:9", "1:1"];
const REVIEW_OPTIONS = [
    { value: "auto", label: "自动按建议修改（推荐）" },
    { value: "check", label: "只检查，不修改" },
    { value: "skip", label: "跳过检查" },
];

const STATUS_LABEL: Record<ManjuBatchItem["status"], string> = { queued: "排队中", running: "运行中", paused: "已暂停", succeeded: "已完成", failed: "失败" };

const DEFAULT_SETTINGS: ManjuBatchSettings = {
    seriesName: "",
    styleId: "",
    styleName: "",
    stylePrompt: "",
    region: "",
    language: "",
    aspectRatio: "9:16",
    segmentSeconds: 10,
    costCapYuan: 30,
    scriptReview: "auto",
    plotMode: "keep",
    dialogueMode: "keep",
    exportMp4: true,
    exportJianying: false,
};

type Picked = { key: string; file: File };

// 客户端「本机存储」的原片只在这台电脑上；排队前先传暂存副本，服务器切分时才能读到原件。浏览器里不做任何事。
async function stageManjuSources(ids: string[]) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return;
    const unavailable = await unavailableDeviceResources(unique);
    const reason = Object.values(unavailable)[0];
    if (reason) throw new Error(`原片${reason}`);
    await stageDeviceResources(unique);
}

function fileKey(file: File) {
    return `${file.name}:${file.size}:${file.lastModified}`;
}

export default function FastaiManjuBatchPage() {
    const { message, modal } = App.useApp();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const inputRef = useRef<HTMLInputElement>(null);
    const [picked, setPicked] = useState<Picked[]>([]);
    const [settings, setSettings] = useState<ManjuBatchSettings>(DEFAULT_SETTINGS);
    const [uploading, setUploading] = useState<{ done: number; total: number; percent: number } | null>(null);
    const [archiveOpen, setArchiveOpen] = useState(false);
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [capItem, setCapItem] = useState<ManjuBatchItem | null>(null);
    const [draftEntry, setDraftEntry] = useState<{ projectId: string; title: string } | null>(null);
    const [modelPicks, setModelPicks] = useState<Partial<Record<DramaCapability, string>>>({});

    const queue = useQuery({ queryKey: QUEUE_KEY, queryFn: ({ signal }) => getManjuBatchQueue(signal), refetchInterval: 3000 });
    const archive = useQuery({ queryKey: ARCHIVE_KEY, queryFn: ({ signal }) => getManjuBatchArchive(signal), enabled: archiveOpen });
    const redrawAccess = useQuery({ queryKey: ["redraw-fastai", "access"], queryFn: ({ signal }) => getRedrawAccess(signal), staleTime: 60_000 });
    const models = useQuery({ queryKey: MODELS_KEY, queryFn: ({ signal }) => getManjuBatchModels(signal), staleTime: 60_000 });
    const chosenModels = useMemo(
        () => Object.fromEntries(MODEL_FIELDS.map(({ capability }) => [capability, effectiveModel(models.data, capability, settings.aspectRatio, modelPicks[capability])])) as Partial<Record<DramaCapability, DramaModelOption>>,
        [models.data, settings.aspectRatio, modelPicks],
    );
    const items = queue.data?.items ?? [];
    const counts = queue.data?.counts;
    // 执行仍按加入的先后；显示时最新加入的在最前面。
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const currentPage = Math.min(page, Math.max(1, Math.ceil(items.length / pageSize)));
    const shown = [...items].reverse().slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const [showTime, setShowTime] = useShowStageTime();
    const sinceUpdate = useSinceUpdate(queue.dataUpdatedAt, showTime && items.some((item) => item.timing));

    // 与后端同一口径：文件名和大小都相同才是续跑，别的剧里同名的「01.mp4」不算。
    const unfinishedFiles = useMemo(() => new Set(items.filter((item) => item.status !== "succeeded").map((item) => `${item.sourceName}:${item.sourceBytes ?? 0}`)), [items]);
    const isResume = (file: File) => unfinishedFiles.has(`${file.name}:${file.size}`);
    const resumeCount = picked.filter((entry) => isResume(entry.file)).length;

    const styleOptions = useMemo(() => [{ value: "", label: "（不指定，沿用默认）" }, ...DRAMA_STYLES.map((style) => ({ value: style.id, label: style.name }))], []);

    const setQueue = (data: ManjuBatchQueue) => queryClient.setQueryData(QUEUE_KEY, data);
    const fail = (error: unknown) => message.error(error instanceof Error ? error.message : "操作失败");

    const action = useMutation({ mutationFn: (fn: () => Promise<ManjuBatchQueue>) => fn(), onSuccess: setQueue, onError: fail });

    const update = <K extends keyof ManjuBatchSettings>(key: K, value: ManjuBatchSettings[K]) => setSettings((prev) => ({ ...prev, [key]: value }));

    const pickStyle = (id: string) => {
        const style = DRAMA_STYLES.find((entry) => entry.id === id);
        setSettings((prev) => ({ ...prev, styleId: style?.id ?? "", styleName: style?.name ?? "", stylePrompt: style?.prompt ?? "" }));
    };

    const onFiles = (files: FileList | null) => {
        // 先取出文件再更新：输入框随后会清空，FileList 跟着变空，更新函数晚执行就读不到了。
        const videos = Array.from(files ?? []).filter((file) => file.type.startsWith("video/"));
        if (!videos.length) return;
        setPicked((prev) => {
            const seen = new Set(prev.map((entry) => entry.key));
            const next = [...prev];
            for (const file of videos) {
                const key = fileKey(file);
                if (!seen.has(key)) {
                    seen.add(key);
                    next.push({ key, file });
                }
            }
            return next;
        });
    };

    const start = async () => {
        if (!picked.length) {
            // 没选新视频时“加入队列并开始”等于继续暂停的任务。
            if (counts?.paused) return action.mutate(resumeManjuBatch);
            return message.warning("请先选择视频");
        }
        const total = picked.reduce((sum, entry) => sum + entry.file.size, 0) || 1;
        let uploadedBefore = 0;
        const ids: string[] = [];
        const names: Record<string, string> = {};
        setUploading({ done: 0, total: picked.length, percent: 0 });
        try {
            for (const [index, entry] of picked.entries()) {
                const resource = await uploadResourceFile(entry.file, "video", { fileName: entry.file.name }, (loaded) => {
                    setUploading({ done: index, total: picked.length, percent: Math.round(((uploadedBefore + loaded) / total) * 100) });
                });
                uploadedBefore += entry.file.size;
                ids.push(resource.id);
                names[resource.id] = entry.file.name;
            }
            setUploading({ done: picked.length, total: picked.length, percent: 100 });
            await stageManjuSources(ids);
            const data = await createManjuBatch({
                resourceIds: ids,
                names,
                settings: { ...settings, textModel: chosenModels.text?.choice, imageModel: chosenModels.image?.choice, videoModel: chosenModels.video?.choice },
            });
            setQueue(data);
            setPicked([]);
            setPage(1);
            message.success(`已加入队列：${ids.length} 个视频`);
        } catch (error) {
            fail(error);
        } finally {
            setUploading(null);
        }
    };

    const confirmDeleteProject = (item: ManjuBatchItem) => {
        modal.confirm({
            title: `删除「${item.title}」的项目？`,
            content: item.redrawProjectId || item.dramaProjectId ? "项目和它生成的图片、视频会一起删除，任务也会移出队列。" : "这个任务还没有建项目，只会移出队列。",
            okText: "删除",
            okButtonProps: { danger: true },
            cancelText: "取消",
            onOk: () => action.mutateAsync(() => deleteManjuBatchProject(item.id)),
        });
    };

    // 旧引擎上失败的任务：说明会换新引擎从头重跑，确认后再重跑（§6.5.1）。
    const retryItem = (item: ManjuBatchItem) => {
        if (item.engine === "legacy" && item.status === "failed") {
            modal.confirm({
                title: `用新引擎重跑「${item.title}」？`,
                content: "这个任务是旧引擎跑的。重试会用新的转绘引擎从头重跑，已花的费用不退，也不复用旧项目的图片和视频；旧项目会保留。",
                okText: "用新引擎重跑",
                cancelText: "取消",
                onOk: () =>
                    action.mutateAsync(async () => {
                        await stageManjuSources([item.sourceResourceId]);
                        return retryManjuBatchItemOnRedraw(item.id);
                    }),
            });
            return;
        }
        action.mutate(async () => {
            await stageManjuSources([item.sourceResourceId]);
            return retryManjuBatchItem(item.id);
        });
    };

    const projectPath = (item: { redrawProjectId?: string; dramaProjectId: string }) => (item.redrawProjectId ? `/redraw/${item.redrawProjectId}` : item.dramaProjectId ? `/projects/${item.dramaProjectId}` : "");

    const busy = uploading !== null || action.isPending;

    return (
        <div className="fastai-manju-batch">
            <FastaiAdminAllProjects module="manju-batch" />
            <section className="fastai-manju-batch-card">
                <header className="fastai-manju-batch-head">
                    <h1>批量转绘</h1>
                    <span>一次导入多个视频，每个视频一个任务，自动排队跑完整流程</span>
                    {redrawAccess.data?.enabled ? <Link to="/redraw">AI 转绘 →</Link> : null}
                    <FastaiTutorialLink slug="batch-redraw" />
                </header>

                <div className="fastai-manju-batch-pick">
                    <Button type="primary" className="fastai-manju-batch-primary" onClick={() => inputRef.current?.click()} disabled={busy}>
                        + 选择视频
                    </Button>
                    <span className="fastai-manju-batch-muted">
                        已选 {picked.length} 个视频{resumeCount ? `（续跑 ${resumeCount} 个）` : ""}
                        {uploading ? ` · 上传中 ${uploading.done}/${uploading.total}（${uploading.percent}%）` : ""}
                    </span>
                    <Button onClick={() => setPicked([])} disabled={busy || !picked.length}>
                        清空
                    </Button>
                    <input
                        ref={inputRef}
                        type="file"
                        accept="video/*"
                        multiple
                        hidden
                        onChange={(event) => {
                            onFiles(event.target.files);
                            event.target.value = "";
                        }}
                    />
                </div>
                {picked.length ? (
                    <ul className="fastai-manju-batch-files">
                        {picked.map((entry) => (
                            <li key={entry.key}>
                                <span>{entry.file.name}</span>
                                {isResume(entry.file) ? <em>续跑</em> : null}
                                <button type="button" aria-label={`移除 ${entry.file.name}`} onClick={() => setPicked((prev) => prev.filter((p) => p.key !== entry.key))} disabled={busy}>
                                    ×
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : null}

                <div className="fastai-manju-batch-grid">
                    <label>
                        <span>剧名（用于角色库分组）</span>
                        <Input className="is-warm" placeholder="例：大婚当日另择良人" maxLength={60} value={settings.seriesName} onChange={(event) => update("seriesName", event.target.value)} />
                    </label>
                    <label>
                        <span>风格预设</span>
                        <Select className="is-warm" showSearch optionFilterProp="label" options={styleOptions} value={settings.styleId} onChange={pickStyle} />
                    </label>
                    <label>
                        <span>地区</span>
                        <Select className="is-warm" options={[{ value: "", label: "（不变）" }, ...REGIONS.map((value) => ({ value, label: value }))]} value={settings.region} onChange={(value) => update("region", value)} />
                    </label>
                    <label>
                        <span>台词语言</span>
                        <Select className="is-warm" options={[{ value: "", label: "（不变）" }, ...LANGUAGES.map((value) => ({ value, label: value }))]} value={settings.language} onChange={(value) => update("language", value)} />
                    </label>
                    <label>
                        <span>成片比例</span>
                        <Select className="is-warm" options={RATIOS.map((value) => ({ value, label: value }))} value={settings.aspectRatio} onChange={(value) => update("aspectRatio", value)} />
                    </label>
                    <label>
                        <span>每段时长（秒，超过 15 需视频模型支持）</span>
                        <InputNumber min={4} max={30} precision={0} value={settings.segmentSeconds} onChange={(value) => update("segmentSeconds", Number(value) || 10)} />
                    </label>
                    <label>
                        <span>费用上限（元）</span>
                        <InputNumber min={1} max={100000} precision={2} value={settings.costCapYuan} onChange={(value) => update("costCapYuan", Number(value) || 30)} />
                    </label>
                    <label>
                        <span>剧本检查</span>
                        <Select className="is-warm" options={REVIEW_OPTIONS} value={settings.scriptReview} onChange={(value) => update("scriptReview", value)} />
                    </label>
                    {MODEL_FIELDS.map(({ capability, label, empty }) => (
                        <label key={capability}>
                            <span>{label}</span>
                            <Select
                                className="is-warm"
                                showSearch
                                optionFilterProp="label"
                                loading={models.isLoading}
                                notFoundContent={models.isLoading ? "加载中…" : empty}
                                placeholder={models.isLoading ? "加载中…" : empty}
                                options={(models.data?.options[capability] ?? [])
                                    .filter((option) => capability !== "video" || option.videoRatios?.includes(settings.aspectRatio))
                                    .map((option) => ({ value: modelKey(option.choice), label: modelOptionLabel(option) }))}
                                value={chosenModels[capability] ? modelKey(chosenModels[capability]?.choice) : undefined}
                                onChange={(value: string) => setModelPicks((prev) => ({ ...prev, [capability]: value }))}
                            />
                        </label>
                    ))}
                </div>

                <div className="fastai-manju-batch-options">
                    <span className="fastai-manju-batch-muted">剧情</span>
                    <Radio.Group
                        value={settings.plotMode}
                        onChange={(event) => update("plotMode", event.target.value)}
                        options={[
                            { value: "keep", label: "保留原剧情" },
                            { value: "adapt", label: "允许改编" },
                        ]}
                    />
                    <span className="fastai-manju-batch-muted">台词</span>
                    <Radio.Group
                        value={settings.dialogueMode}
                        onChange={(event) => update("dialogueMode", event.target.value)}
                        options={[
                            { value: "keep", label: "保留原台词" },
                            { value: "localize", label: "本地化" },
                            { value: "shorten", label: "缩短改写" },
                        ]}
                    />
                    <Checkbox checked={settings.exportMp4} onChange={(event) => update("exportMp4", event.target.checked)}>
                        导出成片
                    </Checkbox>
                    <Checkbox checked={settings.exportJianying} onChange={(event) => update("exportJianying", event.target.checked)}>
                        导出剪映草稿
                    </Checkbox>
                </div>

                <div className="fastai-manju-batch-actions">
                    <Button type="primary" className="fastai-manju-batch-primary" loading={uploading !== null} disabled={action.isPending} onClick={() => void start()}>
                        加入队列并开始
                    </Button>
                    <Button disabled={busy} onClick={() => action.mutate(pauseManjuBatch)}>
                        暂停
                    </Button>
                    <Button
                        disabled={busy}
                        onClick={() =>
                            action.mutate(async () => {
                                await stageManjuSources(items.filter((item) => item.status === "failed").map((item) => item.sourceResourceId));
                                return retryFailedManjuBatch();
                            })
                        }
                    >
                        只重跑失败
                    </Button>
                    <Button disabled={busy} onClick={() => action.mutate(unlockManjuBatch)}>
                        重启解锁
                    </Button>
                    <Button onClick={() => setArchiveOpen(true)}>打开归档目录</Button>
                    <Button onClick={() => setLibraryOpen(true)}>剧集素材库</Button>
                </div>
            </section>

            <section className="fastai-manju-batch-card">
                <header className="fastai-manju-batch-head">
                    <h2>任务队列</h2>
                    <span>
                        共 {counts?.total ?? 0} · 运行 {counts?.running ?? 0} · 排队 {counts?.queued ?? 0} · 完成 {counts?.succeeded ?? 0} · 失败 {counts?.failed ?? 0}
                        {counts?.paused ? ` · 暂停 ${counts.paused}` : ""}
                    </span>
                    <label className="fastai-manju-batch-time-switch">
                        <Switch size="small" checked={showTime} onChange={setShowTime} />
                        显示步骤耗时
                    </label>
                </header>
                {queue.isError ? <p className="fastai-manju-batch-empty">{queue.error instanceof Error ? queue.error.message : "队列加载失败"}</p> : null}
                {!queue.isError && !items.length ? <p className="fastai-manju-batch-empty">{queue.isLoading ? "加载中…" : "还没有任务。选择视频后点“加入队列并开始”。"}</p> : null}
                <div className="fastai-manju-batch-list">
                    {shown.map((item) => (
                        <article key={item.id} className="fastai-manju-batch-item" data-status={item.status}>
                            <div className="fastai-manju-batch-item-head">
                                <strong>{item.title}</strong>
                                <span className={`fastai-manju-batch-status is-${item.status}`}>{STATUS_LABEL[item.status]}</span>
                                {item.engine === "legacy" ? <span className="fastai-manju-batch-engine">旧引擎</span> : null}
                                <span className="fastai-manju-batch-item-source" title={item.sourceName}>
                                    {item.sourceName}
                                    {item.spentMicrocredits > 0 ? ` · 已用 ${(item.spentMicrocredits / 1_000_000).toFixed(2)} 元` : ""}
                                    {showTime && item.elapsedMs !== undefined ? ` · 总耗时 ${formatElapsed(item.elapsedMs + (item.timing ? sinceUpdate : 0))}` : ""}
                                </span>
                                <div className="fastai-manju-batch-item-actions">
                                    <Button size="small" disabled={!projectPath(item)} onClick={() => navigate(projectPath(item))}>
                                        打开
                                    </Button>
                                    <Button size="small" disabled={action.isPending} onClick={() => confirmDeleteProject(item)}>
                                        删项目
                                    </Button>
                                    {item.overBudget ? (
                                        <Button size="small" disabled={action.isPending} onClick={() => setCapItem(item)}>
                                            调高上限
                                        </Button>
                                    ) : (
                                        <Button size="small" disabled={action.isPending || (item.status !== "failed" && item.status !== "paused")} onClick={() => retryItem(item)}>
                                            重试
                                        </Button>
                                    )}
                                    <Button size="small" disabled={action.isPending} onClick={() => action.mutate(() => removeManjuBatchItem(item.id))}>
                                        移除
                                    </Button>
                                </div>
                            </div>
                            <ol className="fastai-manju-batch-stages">
                                {item.stages.map((stage) => (
                                    <li key={stage.key} className={`is-${stage.state}`} title={stage.detail || undefined}>
                                        {stage.label}
                                        {stage.state === "done" ? "✓" : stage.state === "skipped" ? "–" : stage.state === "failed" ? "✕" : ""}
                                        {stage.state === "running" && stage.detail ? <small>{stage.detail}</small> : null}
                                        {showTime && stage.state !== "skipped" && stage.elapsedMs !== undefined ? <small className="is-time">{formatElapsed(stage.elapsedMs + (item.timing && stage.state === "running" ? sinceUpdate : 0))}</small> : null}
                                    </li>
                                ))}
                            </ol>
                            <div className="fastai-manju-batch-progress" role="progressbar" aria-valuenow={item.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`${item.title} 进度`}>
                                <span style={{ width: `${item.progress}%` }} />
                            </div>
                            {item.error ? <p className="fastai-manju-batch-error">{item.error}</p> : null}
                        </article>
                    ))}
                </div>
                <PaginationBar
                    current={currentPage}
                    pageSize={pageSize}
                    total={items.length}
                    pageSizeOptions={[10, 20, 50]}
                    itemLabel="个任务"
                    alwaysShow={items.length > 10}
                    onChange={(nextPage, nextSize) => {
                        setPage(nextPage);
                        setPageSize(nextSize);
                    }}
                />
            </section>

            {capItem ? (
                <FastaiCostCapModal
                    item={capItem}
                    onClose={() => setCapItem(null)}
                    onSubmit={async (yuan) => {
                        await action.mutateAsync(() => raiseManjuBatchCostCap(capItem.id, yuan));
                        setCapItem(null);
                    }}
                />
            ) : null}
            {draftEntry ? <FastaiRedrawJianyingModal projectId={draftEntry.projectId} title={draftEntry.title} onClose={() => setDraftEntry(null)} /> : null}
            <RedrawLibraryDrawer open={libraryOpen} onClose={() => setLibraryOpen(false)} />
            <AppDrawer title="归档目录" open={archiveOpen} onClose={() => setArchiveOpen(false)} width={520}>
                {archive.isLoading ? <p className="fastai-manju-batch-empty">加载中…</p> : null}
                {archive.isError ? <p className="fastai-manju-batch-empty">{archive.error instanceof Error ? archive.error.message : "加载失败"}</p> : null}
                {archive.data && !archive.data.length ? <p className="fastai-manju-batch-empty">还没有完成的任务。</p> : null}
                <ul className="fastai-manju-batch-archive">
                    {archive.data?.map((entry) => (
                        <li key={entry.id}>
                            <strong>{entry.title}</strong>
                            <div>
                                {entry.finalResourceId ? (
                                    <Button size="small" icon={<Download size={14} />} href={resourceFileUrl(entry.finalResourceId)} download={`${entry.title}.mp4`}>
                                        成片
                                    </Button>
                                ) : null}
                                {entry.jianyingReady && entry.redrawProjectId ? (
                                    <Button size="small" icon={<FolderOpen size={14} />} onClick={() => setDraftEntry({ projectId: entry.redrawProjectId!, title: entry.title })}>
                                        剪映草稿
                                    </Button>
                                ) : entry.jianyingReady && entry.episodeId ? (
                                    <Button size="small" icon={<FolderOpen size={14} />} onClick={() => navigate(`/projects/${entry.dramaProjectId}/e/${entry.episodeId}`)}>
                                        剪映草稿
                                    </Button>
                                ) : null}
                                {projectPath(entry) ? (
                                    <Button size="small" onClick={() => navigate(projectPath(entry))}>
                                        项目
                                    </Button>
                                ) : null}
                            </div>
                        </li>
                    ))}
                </ul>
            </AppDrawer>
        </div>
    );
}

// fastai: 转绘引擎——项目列表与新建。画风转绘在这里选画风和"改什么"。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Input, InputNumber, Radio, Select, Table } from "antd";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";

import { FastaiAdminAllProjects } from "@/components/layout/fastai-admin-view";
import { FastaiTutorialLink } from "@/components/layout/fastai-tutorial-link"; // fastai: 视频教程
import { PaginationBar } from "@/components/layout/workspace-page";
import { EmptyState } from "@/components/ui/product/empty-state";
import type { DramaModelOption } from "@/services/api/drama";
import { createRedrawProject, deleteRedrawProject, getRedrawAccess, getRedrawModels, listRedrawProjects, redrawModeLabel, type RedrawMode, type RedrawProjectSummary, type RedrawSettings } from "@/services/api/redraw-fastai";
import { uploadResourceFile } from "@/services/api/resources";
import { stageDeviceResources, unavailableDeviceResources } from "@/services/fastai-native/bootstrap";

import { RedrawLibraryDrawer } from "./fastai-redraw-library-drawer";
import { DEFAULT_LOCALIZATION, LocalizedSettingsForm } from "./fastai-redraw-localized";
import { REDRAW_STATUS_LABEL, redrawModelKey, redrawStatusColor, formatRedrawDuration } from "./fastai-redraw-shared";
import { RedrawStatusTag } from "./fastai-redraw-status-tag";
import "./fastai-redraw.css";

const LANGUAGES = [
    { value: "zh", label: "中文" },
    { value: "en", label: "英语" },
    { value: "ja", label: "日语" },
    { value: "ko", label: "韩语" },
    { value: "es", label: "西班牙语" },
    { value: "pt", label: "葡萄牙语" },
    { value: "id", label: "印尼语" },
    { value: "th", label: "泰语" },
    { value: "vi", label: "越南语" },
];

// 每种转绘方式对应的视频教程。
const TUTORIAL_BY_KIND = { localized: "style-redraw", precise: "precise-redraw", gridstyle: "grid-redraw" } as const;

export default function FastaiRedrawPage() {
    const { message, modal } = App.useApp();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const inputRef = useRef<HTMLInputElement>(null);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [files, setFiles] = useState<File[]>([]);
    // fastai: 画风宫格版走精准管线（逐镜头宫格），只是不出设定图、用文字重塑外观（§6.4.1）。
    const [kind, setKind] = useState<RedrawMode | "gridstyle">("localized");
    const mode: RedrawMode = kind === "gridstyle" ? "precise" : kind;
    const [title, setTitle] = useState("");
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [seriesName, setSeriesName] = useState("");
    const [settings, setSettings] = useState<RedrawSettings>({ language: "zh", segmentSeconds: 0, budgetYuan: 0, localization: DEFAULT_LOCALIZATION, videoResolution: "480p" });
    const [modelPick, setModelPick] = useState("");
    const [uploading, setUploading] = useState<number | null>(null);

    const access = useQuery({ queryKey: ["redraw-fastai", "access"], queryFn: ({ signal }) => getRedrawAccess(signal), staleTime: 60_000 });
    const enabled = access.data?.enabled === true;
    const projects = useQuery({
        queryKey: ["redraw-fastai", "projects", page, pageSize],
        queryFn: ({ signal }) => listRedrawProjects(page, pageSize, signal),
        enabled,
        refetchInterval: (query) => (query.state.data?.items.some((item) => item.status === "running" || item.status === "queued") ? 4000 : false),
    });
    const total = projects.data?.total ?? 0;
    // 删掉最后一页仅剩的项目后，退回还有内容的那一页。
    useEffect(() => {
        if (projects.data) setPage((prev) => Math.min(prev, Math.max(1, Math.ceil(total / pageSize))));
    }, [projects.data, total, pageSize]);
    const models = useQuery({ queryKey: ["redraw-fastai", "models"], queryFn: ({ signal }) => getRedrawModels(signal), enabled, staleTime: 60_000 });
    const textOptions: DramaModelOption[] = models.data?.options.text ?? [];
    const imageOptions: DramaModelOption[] = models.data?.options.image ?? [];
    const videoOptions: DramaModelOption[] = models.data?.options.video ?? [];

    const pickFiles = (list: FileList | null) => {
        const videos = Array.from(list ?? []).filter((file) => file.type.startsWith("video/"));
        if (!videos.length) return;
        // 画风转绘只收一个视频；精准转绘可以把一集的多个片段按顺序拼起来。
        setFiles((prev) => (mode === "precise" ? [...prev, ...videos] : videos.slice(0, 1)));
    };

    const create = async () => {
        if (!files.length) return message.warning("请先选择视频");
        if (kind !== "precise" && !settings.localization?.style.name.trim() && !settings.localization?.style.description.trim()) return message.warning("请先选择画风");
        setUploading(0);
        try {
            const total = files.reduce((sum, file) => sum + file.size, 0) || 1;
            let before = 0;
            const ids: string[] = [];
            for (const file of files) {
                const resource = await uploadResourceFile(file, "video", { fileName: file.name }, (loaded) => setUploading(Math.round(((before + loaded) / total) * 100)));
                before += file.size;
                ids.push(resource.id);
            }
            const unavailable = await unavailableDeviceResources(ids);
            const reason = Object.values(unavailable)[0];
            if (reason) throw new Error(`原片${reason}`);
            await stageDeviceResources(ids);
            const chosen = textOptions.find((option) => redrawModelKey(option.choice) === modelPick);
            const project = await createRedrawProject({
                mode,
                title: title.trim() || files[0].name.replace(/\.[^.]+$/, ""),
                seriesName: seriesName.trim(),
                resourceIds: ids,
                // 精准转绘最多带画风：台词、剧情、人物都不改。
                settings:
                    mode === "localized"
                        ? { ...settings, textModel: chosen?.choice }
                        : {
                              ...settings,
                              gridStyle: kind === "gridstyle",
                              textModel: chosen?.choice,
                              localization: kind === "gridstyle" ? settings.localization : settings.localization ? ({ style: settings.localization.style } as RedrawSettings["localization"]) : undefined,
                          },
                start: true,
            });
            if (project.resumed) message.info("这个视频已有转绘项目，已打开原项目");
            await queryClient.invalidateQueries({ queryKey: ["redraw-fastai", "projects"] });
            navigate(`/redraw/${project.id}`);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "创建失败");
        } finally {
            setUploading(null);
        }
    };

    const remove = (item: RedrawProjectSummary) =>
        modal.confirm({
            title: `删除「${item.title}」？`,
            content: "只删除转绘项目、台词和分析记录；生成的片段、音频等素材保留在素材库。",
            okText: "删除",
            okButtonProps: { danger: true },
            cancelText: "取消",
            onOk: async () => {
                await deleteRedrawProject(item.id);
                await queryClient.invalidateQueries({ queryKey: ["redraw-fastai", "projects"] });
            },
        });

    if (access.isLoading) return <div className="fastai-redraw" />;
    if (!enabled) {
        return (
            <div className="fastai-redraw">
                <EmptyState title="AI 转绘暂未对当前账号开放" description="需要使用请联系管理员。" />
            </div>
        );
    }

    return (
        <div className="fastai-redraw">
            <FastaiAdminAllProjects module="redraw" />
            <section className="fastai-redraw-card">
                <header className="fastai-redraw-head">
                    <h1>AI 转绘</h1>
                    <span>导入原片后自动切分、识别台词、逐镜头分析，整理出台词表和角色、场景、道具资产</span>
                    <FastaiTutorialLink slug={TUTORIAL_BY_KIND[kind]} />
                </header>
                <div className="fastai-redraw-form">
                    <label>
                        <span>转绘方式</span>
                        <Radio.Group
                            value={kind}
                            onChange={(event) => {
                                setKind(event.target.value);
                                setSettings((prev) => ({
                                    ...prev,
                                    gridStyle: event.target.value === "gridstyle",
                                    // 默认出设定图：多个镜头时，不出设定图同一个人的脸和衣服会变。
                                    gridStyleDesigns: event.target.value === "gridstyle" ? (prev.gridStyleDesigns ?? true) : undefined,
                                    // 精准转绘默认沿用原片画风，不带之前选的画风。
                                    localization: event.target.value === "precise" ? DEFAULT_LOCALIZATION : prev.localization,
                                }));
                                setFiles((prev) => prev.slice(0, 1));
                            }}
                            options={[
                                { value: "localized", label: "画风转绘（换画风、换角色）" },
                                { value: "precise", label: "精准转绘（沿用原片画风，逐镜头对齐）" },
                                { value: "gridstyle", label: "画风宫格版（按宫格换画风，可换语言、外貌、服装、地区和名字）" },
                            ]}
                        />
                    </label>
                    <label>
                        <span>原片</span>
                        <div className="fastai-redraw-row">
                            <Button onClick={() => inputRef.current?.click()} disabled={uploading !== null}>
                                {mode === "precise" ? "+ 添加视频（可多个，按顺序拼接）" : "选择视频"}
                            </Button>
                            <span className="fastai-redraw-muted">{files.length ? files.map((file) => file.name).join("、") : "单集最长 3 小时"}</span>
                            {files.length ? (
                                <Button type="text" size="small" onClick={() => setFiles([])} disabled={uploading !== null}>
                                    清空
                                </Button>
                            ) : null}
                        </div>
                        <input
                            ref={inputRef}
                            type="file"
                            accept="video/*"
                            multiple={mode === "precise"}
                            hidden
                            onChange={(event) => {
                                pickFiles(event.target.files);
                                event.target.value = "";
                            }}
                        />
                    </label>
                    <div className="fastai-redraw-grid">
                        <label>
                            <span>标题</span>
                            <Input placeholder="默认用文件名" maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} />
                        </label>
                        <label>
                            <span>剧名（同剧多集共用角色）</span>
                            <Input placeholder="可不填" maxLength={60} value={seriesName} onChange={(event) => setSeriesName(event.target.value)} />
                        </label>
                        <label>
                            <span>原片语言</span>
                            <Select options={LANGUAGES} value={settings.language} onChange={(value) => setSettings((prev) => ({ ...prev, language: value }))} />
                        </label>
                        <label>
                            <span>镜头时长（秒，超过 15 需视频模型支持）</span>
                            <InputNumber
                                min={0}
                                max={30}
                                precision={0}
                                placeholder={mode === "precise" ? "默认 15" : "默认 10"}
                                value={settings.segmentSeconds || null}
                                onChange={(value) => setSettings((prev) => ({ ...prev, segmentSeconds: Number(value) >= 4 ? Number(value) : 0 }))}
                            />
                        </label>
                        <label>
                            <span>分析模型（需能看视频）</span>
                            <Select
                                showSearch
                                optionFilterProp="label"
                                loading={models.isLoading}
                                placeholder="自动选择"
                                allowClear
                                notFoundContent="没有能识别视频的文本模型"
                                value={modelPick || undefined}
                                onChange={(value) => setModelPick(value ?? "")}
                                options={textOptions.map((option) => ({ value: redrawModelKey(option.choice), label: option.priceLabel ? `${option.label} · ${option.priceLabel}` : option.label }))}
                            />
                        </label>
                        <label>
                            <span>费用上限（元，0 不限）</span>
                            <InputNumber min={0} max={100000} precision={2} value={settings.budgetYuan} onChange={(value) => setSettings((prev) => ({ ...prev, budgetYuan: Number(value) || 0 }))} />
                        </label>
                    </div>
                    <LocalizedSettingsForm key={kind} value={settings} onChange={setSettings} imageOptions={imageOptions} videoOptions={videoOptions} precise={mode === "precise"} />
                    <div className="fastai-redraw-row">
                        <Button type="primary" loading={uploading !== null} disabled={!files.length || (kind === "gridstyle" && !settings.localization?.style.name.trim())} onClick={() => void create()}>
                            {uploading !== null ? `上传中 ${uploading}%` : "创建并开始"}
                        </Button>
                        <span className="fastai-redraw-muted">{mode === "localized" ? "会在「确认台词」和「确认人物与剧本」停下来，等你核对后再继续" : "跑到「确认台词」会停下来，等你核对后再继续"}</span>
                    </div>
                </div>
            </section>

            <section className="fastai-redraw-card">
                <header className="fastai-redraw-head">
                    <h2>我的转绘项目</h2>
                    <Button onClick={() => setLibraryOpen(true)}>剧集素材库</Button>
                </header>
                <RedrawLibraryDrawer open={libraryOpen} onClose={() => setLibraryOpen(false)} />
                <Table<RedrawProjectSummary>
                    rowKey="id"
                    size="middle"
                    loading={projects.isLoading}
                    dataSource={projects.data?.items ?? []}
                    locale={{ emptyText: "还没有转绘项目" }}
                    pagination={false}
                    columns={[
                        { title: "标题", dataIndex: "title", render: (value: string, item) => <Link to={`/redraw/${item.id}`}>{value}</Link> },
                        { title: "方式", dataIndex: "mode", width: 110, render: (value: RedrawMode, item) => redrawModeLabel(value, item.gridStyle) },
                        { title: "时长", dataIndex: "durationMs", width: 90, render: (value: number) => formatRedrawDuration(value) },
                        {
                            title: "状态",
                            dataIndex: "status",
                            width: 140,
                            render: (value: RedrawProjectSummary["status"], item) => (
                                <RedrawStatusTag status={value} title={item.error || undefined}>
                                    {REDRAW_STATUS_LABEL[value] ?? value}
                                </RedrawStatusTag>
                            ),
                        },
                        { title: "创建时间", dataIndex: "createdAt", width: 170, render: (value: string) => new Date(value).toLocaleString("zh-CN") },
                        { title: "更新时间", dataIndex: "updatedAt", width: 170, render: (value: string) => new Date(value).toLocaleString("zh-CN") },
                        {
                            title: "",
                            width: 80,
                            render: (_, item) => (
                                <Button type="text" size="small" danger onClick={() => remove(item)}>
                                    删除
                                </Button>
                            ),
                        },
                    ]}
                />
                <PaginationBar
                    current={page}
                    pageSize={pageSize}
                    total={total}
                    pageSizeOptions={[10, 20, 50]}
                    itemLabel="个项目"
                    alwaysShow={total > 10}
                    onChange={(nextPage, nextSize) => {
                        setPage(nextPage);
                        setPageSize(nextSize);
                    }}
                />
            </section>
        </div>
    );
}

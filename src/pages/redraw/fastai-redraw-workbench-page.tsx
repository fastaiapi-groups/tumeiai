// fastai: 转绘引擎工作台：进度与日志、台词核对、资产整理、镜头分析、调用记录；画风转绘另有人物表、镜头视频、成片（fastai-redraw-localized.tsx）。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Checkbox, Input, InputNumber, Select, Table, Tabs, Tag, Tooltip } from "antd";
import { ArrowLeft, Pencil } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";

import { AppDrawer } from "@/components/ui/product/app-drawer";
import { AppModal } from "@/components/ui/product/app-modal";
import {
    applyRedrawDedupe,
    confirmRedrawDialogue,
    createRedrawAsset,
    deleteRedrawAsset,
    dismissRedrawLineDiff,
    getRedrawCall,
    getRedrawCalls,
    getRedrawDedupe,
    getRedrawLineVersions,
    getRedrawModels,
    getRedrawProject,
    getRedrawSRT,
    mergeRedrawAsset,
    pauseRedrawProject,
    requestRedrawAction,
    rerunRedrawASR,
    restoreRedrawLines,
    retryRedrawAnalysis,
    runRedrawProject,
    saveRedrawCuts,
    saveRedrawLines,
    saveRedrawShotAnalysis,
    updateRedrawAsset,
    redrawModeLabel,
    type RedrawAsset,
    type RedrawAttachmentKind,
    type RedrawAssetInput,
    type RedrawAssetType,
    type RedrawCall,
    type RedrawLine,
    type RedrawProject,
    type RedrawShot,
    type RedrawStep,
    extractRedrawVoiceRefs,
    generateRedrawAttachment,
    setRedrawVoiceRef,
} from "@/services/api/redraw-fastai";
import { resourceFileUrl, uploadResourceFile } from "@/services/api/resources";

import { DesignsPanel } from "./fastai-redraw-designs";
import { RedrawFinalPanel } from "./fastai-redraw-finish";
import { redrawLinesToText, redrawTextToLines } from "./fastai-redraw-lines-text";
import { CastPanel, LocalizedSettingsButton, LocalizedShotsPanel } from "./fastai-redraw-localized";
import { DIFF_LABEL, REDRAW_STATUS_LABEL, REDRAW_STEP_LABEL, applySpeakerValue, downloadText, formatRedrawDuration, formatRedrawTime, redrawStatusColor, speakerValue } from "./fastai-redraw-shared";
import { RedrawStatusTag } from "./fastai-redraw-status-tag";
import { RedrawAssistantDrawer } from "./fastai-redraw-assistant";
import { GridLocalPanel } from "./fastai-redraw-grid-local";
import { PreciseGridPanel, PreciseVideosPanel } from "./fastai-redraw-precise";
import { RedrawLibraryDrawer } from "./fastai-redraw-library-drawer";
import { ScriptBookPanel } from "./fastai-redraw-script-book";
import { ScriptStudioPanel } from "./fastai-redraw-script-studio";
import { RedrawTitle } from "./fastai-redraw-title";
import { REDRAW_RECORD_TABS, REDRAW_WIZARD, redrawStepTabs, redrawWizardCurrent, redrawWizardEngineSteps, redrawWizardIndexOfTab, redrawWizardStatus, redrawWizardTabs } from "./fastai-redraw-wizard";
import "./fastai-redraw.css";

const ASSET_TYPE_LABEL: Record<RedrawAssetType, string> = { character: "角色", scene: "场景", prop: "道具" };

function errorText(error: unknown, fallback = "操作失败") {
    return error instanceof Error ? error.message : fallback;
}

export default function FastaiRedrawWorkbenchPage() {
    const { id = "" } = useParams();
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const queryKey = useMemo(() => ["redraw-fastai", "project", id], [id]);
    const project = useQuery({
        queryKey,
        queryFn: ({ signal }) => getRedrawProject(id, signal),
        refetchInterval: (query) => (query.state.data && redrawBusyInBackground(query.state.data) ? 3000 : false),
    });
    const topRef = useRef<HTMLElement>(null);
    const [busy, setBusy] = useState(false);
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [assistantOpen, setAssistantOpen] = useState(false);
    // 用户没点过之前跟着进度走；点过以后停在用户选的地方。
    const [picked, setPicked] = useState("");
    const [record, setRecord] = useState("");
    const data = project.data;
    const localized = data?.mode === "localized";
    const models = useQuery({ queryKey: ["redraw-fastai", "models"], queryFn: ({ signal }) => getRedrawModels(signal), enabled: !!data, staleTime: 60_000 });

    const act = async (fn: () => Promise<RedrawProject | unknown>, done?: string) => {
        setBusy(true);
        try {
            const result = await fn();
            if (result && typeof result === "object" && "steps" in result) queryClient.setQueryData(queryKey, result);
            else await queryClient.invalidateQueries({ queryKey });
            if (done) message.success(done);
            return true;
        } catch (error) {
            message.error(errorText(error));
            return false;
        } finally {
            setBusy(false);
        }
    };

    if (project.isLoading) return <div className="fastai-redraw" />;
    if (!data) {
        return (
            <div className="fastai-redraw">
                <p role="alert">{errorText(project.error, "项目不存在")}</p>
            </div>
        );
    }
    const running = data.status === "running" || data.status === "queued";
    const setTab = (next: string) => (REDRAW_RECORD_TABS.includes(next) ? setRecord(next) : setPicked(next));
    const defaultTab = (index: number) => {
        // 等确认剧本时直接停在剧本页；其余停在这一步的第一个页签。
        if (localized && REDRAW_WIZARD[index].key === "script" && data.steps.some((step) => step.name === "confirm_cast" && step.status === "waiting_user")) return "script";
        return REDRAW_WIZARD[index].tabs[data.mode][0];
    };
    const tab = picked || defaultTab(redrawWizardCurrent(data));
    const stepIndex = Math.max(0, redrawWizardIndexOfTab(data.mode, tab));
    const goStep = (index: number) => {
        setPicked(defaultTab(index));
        topRef.current?.scrollIntoView({ block: "start" });
    };
    const panelProps = { project: data, busy: busy || running, act };
    const panels: Record<string, { label: string; render: () => React.ReactNode }> = {
        shots: { label: `镜头（${data.shots.length}）`, render: () => <ShotsPanel {...panelProps} /> },
        lines: { label: `台词（${data.lines.length}）`, render: () => <LinesPanel {...panelProps} /> },
        local: { label: "改名与翻译", render: () => <GridLocalPanel {...panelProps} /> },
        assets: { label: `资产（${data.assets.length}）`, render: () => <AssetsPanel {...panelProps} /> },
        script: { label: "剧本", render: () => <ScriptStudioPanel {...panelProps} /> },
        cast: { label: `人物表（${data.creative?.cast?.characters.length ?? 0}）`, render: () => <CastPanel {...panelProps} /> },
        designs: { label: "设定图", render: () => <DesignsPanel {...panelProps} /> },
        grid: { label: "宫格", render: () => <PreciseGridPanel {...panelProps} /> },
        videos: { label: "镜头视频", render: () => (localized ? <LocalizedShotsPanel {...panelProps} /> : <PreciseVideosPanel {...panelProps} />) },
        final: { label: "成片", render: () => <RedrawFinalPanel {...panelProps} /> },
        book: { label: "剧本书", render: () => <ScriptBookPanel project={data} /> },
    };
    const tabs = redrawStepTabs(REDRAW_WIZARD[stepIndex], data.mode, data.settings.gridStyle);

    return (
        <div className="fastai-redraw">
            <section className="fastai-redraw-card" ref={topRef}>
                <header className="fastai-redraw-head">
                    <Link to="/redraw" aria-label="返回转绘项目">
                        <ArrowLeft className="size-4" />
                    </Link>
                    <RedrawTitle project={data} act={act} />
                    <RedrawStatusTag status={data.status}>{REDRAW_STATUS_LABEL[data.status] ?? data.status}</RedrawStatusTag>
                    <span>
                        {redrawModeLabel(data.mode, data.settings.gridStyle)} · {formatRedrawDuration(data.durationMs)} · {data.shots.length} 个镜头 · 已花费 {(data.spentMicrocredits / 1e6).toFixed(2)} 元
                    </span>
                    <div className="fastai-redraw-head-actions">
                        <Button onClick={() => setAssistantOpen(true)} aria-pressed={assistantOpen}>
                            AI 助手
                        </Button>
                        {localized ? <Button onClick={() => setLibraryOpen(true)}>素材库</Button> : null}
                        <Button onClick={() => setRecord("log")}>运行记录</Button>
                        <LocalizedSettingsButton project={data} busy={busy || running} act={act} imageOptions={models.data?.options.image ?? []} videoOptions={models.data?.options.video ?? []} />
                        {running ? (
                            <Button onClick={() => void act(() => pauseRedrawProject(id), "已暂停")} disabled={busy}>
                                暂停
                            </Button>
                        ) : (
                            <Button type="primary" onClick={() => void act(() => runRedrawProject(id), "已继续")} disabled={busy || data.status === "succeeded"}>
                                继续
                            </Button>
                        )}
                    </div>
                </header>
                <RedrawAssistantDrawer open={assistantOpen} onClose={() => setAssistantOpen(false)} projectId={id} tabs={redrawWizardTabs(data.mode, data.settings.gridStyle)} setTab={setTab} shotTab="videos" />
                {localized ? <RedrawLibraryDrawer open={libraryOpen} onClose={() => setLibraryOpen(false)} projectId={id} onApplied={() => void queryClient.invalidateQueries({ queryKey })} /> : null}
                {data.error ? (
                    <p className="fastai-redraw-error" role="alert">
                        {data.error}
                    </p>
                ) : null}
                <WizardNav project={data} index={stepIndex} onGo={goStep} />
                <StepBar steps={redrawWizardEngineSteps(data, stepIndex)} />
            </section>

            <section className="fastai-redraw-card">
                {tabs.length > 1 ? <Tabs activeKey={tab} onChange={setTab} items={tabs.map((key) => ({ key, label: panels[key].label, children: panels[key].render() }))} /> : panels[tabs[0]].render()}
                <footer className="fastai-redraw-wizard-foot">
                    <Button disabled={stepIndex === 0} onClick={() => goStep(stepIndex - 1)}>
                        上一步
                    </Button>
                    <span className="fastai-redraw-muted">
                        第 {stepIndex + 1}/{REDRAW_WIZARD.length} 步 · {REDRAW_WIZARD[stepIndex].title}
                    </span>
                    <Button disabled={stepIndex === REDRAW_WIZARD.length - 1} onClick={() => goStep(stepIndex + 1)}>
                        下一步
                    </Button>
                </footer>
            </section>
            <AppDrawer title="运行记录" open={!!record} onClose={() => setRecord("")} width={960}>
                <Tabs
                    activeKey={record || "log"}
                    onChange={setRecord}
                    items={[
                        { key: "log", label: "日志", children: <LogPanel project={data} /> },
                        { key: "calls", label: "调用记录", children: <CallsPanel projectId={id} /> },
                    ]}
                />
            </AppDrawer>
        </div>
    );
}

type ActFn = (fn: () => Promise<RedrawProject | unknown>, done?: string) => Promise<boolean>;
type PanelProps = { project: RedrawProject; busy: boolean; act: ActFn };

/** 还有东西在后台跑：主流程，或者单独出的附件、造型图、去字幕。 */
function redrawBusyInBackground(project: RedrawProject) {
    if (project.status === "running" || project.status === "queued") return true;
    if (Object.values(project.creative?.erase ?? {}).some((job) => job.state === "queued")) return true;
    return project.assets.some(({ design }) => [design?.threeView, design?.roleVideo, design?.voiceSample, ...(design?.outfits ?? []).map((item) => item.image)].some((item) => item?.state === "running"));
}

/** 5 步向导的导航；每一步随时可以点开看。 */
function WizardNav({ project, index, onGo }: { project: RedrawProject; index: number; onGo: (index: number) => void }) {
    return (
        <nav aria-label="转绘步骤">
            <ol className="fastai-redraw-wizard">
                {REDRAW_WIZARD.map((step, i) => {
                    const steps = redrawWizardEngineSteps(project, i);
                    const status = redrawWizardStatus(steps);
                    const attention = steps.reduce((sum, item) => sum + (item.attention ?? 0), 0);
                    return (
                        <li key={step.key}>
                            <button type="button" data-status={status} aria-current={i === index ? "step" : undefined} onClick={() => onGo(i)}>
                                <b>{i + 1}</b>
                                <span>
                                    {step.title}
                                    <small>
                                        {REDRAW_STEP_LABEL[status]}
                                        {attention ? ` · 待处理 ${attention}` : ""}
                                    </small>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}

function StepBar({ steps }: { steps: RedrawStep[] }) {
    return (
        <ol className="fastai-redraw-steps">
            {steps.map((step) => (
                <li key={step.name} data-status={step.status}>
                    <strong>{step.title}</strong>
                    <RedrawStatusTag status={step.status}>{REDRAW_STEP_LABEL[step.status] ?? step.status}</RedrawStatusTag>
                    {step.detail ? <span>{step.detail}</span> : null}
                    {step.attention ? <em>待处理 {step.attention}</em> : null}
                    {step.error ? <span className="fastai-redraw-error">{step.error}</span> : null}
                </li>
            ))}
        </ol>
    );
}

function LinesPanel({ project, busy, act }: PanelProps) {
    const { modal } = App.useApp();
    const [lines, setLines] = useState<RedrawLine[]>(project.lines);
    const [baseVersion, setBaseVersion] = useState(project.linesVersion);
    const [dirty, setDirty] = useState(false);
    const [filter, setFilter] = useState<"all" | "changed" | "uncertain">("all");
    const [versionsOpen, setVersionsOpen] = useState(false);
    const [text, setText] = useState<string | null>(null);
    const [autosave, setAutosave] = useState<"" | "saving" | "saved" | "failed">("");
    const [autosaveError, setAutosaveError] = useState("");
    const queryClient = useQueryClient();
    const linesRef = useRef(lines);
    linesRef.current = lines;

    useEffect(() => {
        // 本地没有未保存的修改时跟随服务端；有修改时保留，保存时按 baseVersion 防覆盖。
        if (!dirty) {
            setLines(project.lines);
            setBaseVersion(project.linesVersion);
        }
    }, [project.lines, project.linesVersion, dirty]);

    const characters = project.assets.filter((asset) => asset.type === "character");
    const speakerOptions = [
        ...characters.map((asset) => ({ value: `c:${asset.key}`, label: asset.name })),
        { value: "narrator", label: "旁白" },
        { value: "voice", label: "画外音" },
        { value: "mixed", label: "多人同时" },
        { value: "non_story", label: "非剧情（不进台词）" },
    ];
    const edit = (no: string, patch: (line: RedrawLine) => RedrawLine) => {
        setLines((prev) => prev.map((line) => (line.no === no ? patch(line) : line)));
        setDirty(true);
    };
    const shown = lines.filter((line) => filter === "all" || (filter === "uncertain" ? line.uncertain : line.diff !== "same" && !line.dismissed));
    const parsed = text === null ? null : redrawTextToLines(text, project.lines, characters);
    const problems = parsed?.problems ?? [];
    const uncertain = lines.filter((line) => line.uncertain).length;
    const changed = lines.filter((line) => line.diff !== "same" && !line.dismissed).length;
    const confirmStep = project.steps.find((step) => step.name === "confirm_dialogue");
    const canConfirm = confirmStep?.status === "waiting_user" || (confirmStep?.status === "pending" && project.steps.find((step) => step.name === "normalize")?.status === "done");

    const save = async () => {
        if (await act(() => saveRedrawLines(project.id, baseVersion, lines), "台词已保存")) {
            setDirty(false);
            setAutosave("");
        }
    };
    // 停手 2.5 秒自动保存。确认台词之后再改会让后面的步骤重做，所以确认后只手动保存。
    const canAutosave = dirty && !busy && !problems.length && !project.dialogueConfirmedAt;
    useEffect(() => {
        if (!canAutosave) return;
        const timer = setTimeout(async () => {
            setAutosave("saving");
            try {
                const next = await saveRedrawLines(project.id, baseVersion, lines, true);
                setBaseVersion(next.linesVersion);
                // 保存期间又改了就保持未保存状态，等下一次自动保存。
                if (linesRef.current === lines) setDirty(false);
                queryClient.setQueryData(["redraw-fastai", "project", project.id], next);
                setAutosave("saved");
                setAutosaveError("");
            } catch (error) {
                setAutosave("failed");
                setAutosaveError(errorText(error, "自动保存失败"));
            }
        }, 2500);
        return () => clearTimeout(timer);
    }, [canAutosave, lines, baseVersion, project.id, queryClient]);
    const editText = (value: string) => {
        setText(value);
        const next = redrawTextToLines(value, project.lines, characters);
        if (next.problems.length) return;
        setLines(next.lines);
        setDirty(true);
    };
    const download = async (kind: "original" | "corrected") => {
        const srt = await getRedrawSRT(project.id, kind);
        if (!srt.text) return void modal.info({ title: "还没有字幕", content: kind === "original" ? "识别还没完成或这集没有识别结果。" : "台词还没整理出来。" });
        downloadText(srt.name, srt.text);
    };

    return (
        <div className="fastai-redraw-panel">
            <div className="fastai-redraw-row">
                <Select
                    value={filter}
                    onChange={setFilter}
                    options={[
                        { value: "all", label: `全部 ${lines.length}` },
                        { value: "changed", label: `改动 ${changed}` },
                        { value: "uncertain", label: `待核对 ${uncertain}` },
                    ]}
                    style={{ width: 140 }}
                />
                <Button aria-pressed={text !== null} disabled={busy || !lines.length || problems.length > 0} onClick={() => setText(text === null ? redrawLinesToText(lines, characters) : null)}>
                    {text === null ? "整段编辑" : "回到表格"}
                </Button>
                <Button type="primary" disabled={!dirty || busy || problems.length > 0} onClick={() => void save()}>
                    保存修改
                </Button>
                <Button
                    disabled={(!dirty && !problems.length) || busy}
                    onClick={() => {
                        setLines(project.lines);
                        setDirty(false);
                        setAutosave("");
                        if (text !== null) setText(redrawLinesToText(project.lines, characters));
                    }}
                >
                    放弃修改
                </Button>
                <Button disabled={busy || dirty || !lines.length} onClick={() => void act(() => requestRedrawAction(project.id, "correct_typos"), "已开始 AI 纠错")}>
                    AI 只纠错字
                </Button>
                <Tooltip title={project.asrSource ? `当前识别来源：${project.asrSource}` : "识别没有结果，台词只靠视频分析"}>
                    <Button
                        disabled={busy || dirty}
                        onClick={() =>
                            modal.confirm({
                                title: "重新识别？",
                                content: "清掉识别结果和视频分析，从识别重新跑；台词、人物表和之后的步骤都会重做，视频分析会重新扣费。",
                                okText: "重新识别",
                                cancelText: "取消",
                                onOk: () => act(() => rerunRedrawASR(project.id), "已安排重新识别，点「继续」开始"),
                            })
                        }
                    >
                        重新识别
                    </Button>
                </Tooltip>
                <Button onClick={() => setVersionsOpen(true)}>历史版本（第 {project.linesVersion} 版）</Button>
                <Button onClick={() => void download("original")}>下载识别字幕</Button>
                <Button onClick={() => void download("corrected")}>下载校对字幕</Button>
                <span className="fastai-redraw-spacer" />
                {autosave || dirty ? (
                    <span className="fastai-redraw-muted" role="status">
                        {autosave === "saving" ? "正在自动保存…" : autosave === "failed" ? `自动保存失败：${autosaveError}` : dirty ? (project.dialogueConfirmedAt ? "有修改，要手动保存" : "有修改，稍后自动保存") : "已自动保存"}
                    </span>
                ) : null}
                {project.dialogueConfirmedAt ? (
                    <Tag color="success">台词已确认</Tag>
                ) : (
                    <Tooltip title={uncertain ? `还有 ${uncertain} 句待核对，也可以先确认` : project.shots.some((shot) => shot.videoResourceId) ? "确认后，台词有改动的镜头会重做并扣费，其它镜头保留" : undefined}>
                        <Button type="primary" disabled={busy || dirty || !canConfirm} onClick={() => void act(() => confirmRedrawDialogue(project.id, project.linesVersion), "台词已确认")}>
                            确认台词
                        </Button>
                    </Tooltip>
                )}
            </div>
            {project.storySummary ? <p className="fastai-redraw-muted">剧情：{project.storySummary}</p> : null}
            {text !== null ? (
                <div className="fastai-redraw-form">
                    <p className="fastai-redraw-muted">每句一行：编号 说话人：台词。说话人可写角色名、旁白、多人、非剧情，或「画外音·名字」。删掉一行就是删掉这句，时间跟着编号走。</p>
                    <Input.TextArea aria-label="整段台词" className="fastai-redraw-json" autoSize={{ minRows: 12, maxRows: 40 }} value={text} disabled={busy} onChange={(event) => editText(event.target.value)} />
                    {problems.length ? (
                        <p className="fastai-redraw-error" role="alert">
                            先改好再保存：{problems.slice(0, 5).join("；")}
                        </p>
                    ) : null}
                </div>
            ) : (
                <Table<RedrawLine>
                    rowKey="no"
                    size="small"
                    dataSource={shown}
                    pagination={{ pageSize: 100, hideOnSinglePage: true }}
                    locale={{ emptyText: "还没有台词" }}
                    rowClassName={(line) => (line.uncertain ? "is-uncertain" : "")}
                    columns={[
                        { title: "编号", dataIndex: "no", width: 72 },
                        { title: "时间", width: 140, render: (_, line) => `${formatRedrawTime(line.start)} – ${formatRedrawTime(line.end)}` },
                        {
                            title: "说话人",
                            width: 170,
                            render: (_, line) => <Select size="small" style={{ width: "100%" }} value={speakerValue(line)} options={speakerOptions} disabled={busy} onChange={(value) => edit(line.no, (current) => applySpeakerValue(current, value))} />,
                        },
                        {
                            title: "台词",
                            render: (_, line) => (
                                <div className="fastai-redraw-line">
                                    <Input.TextArea autoSize={{ minRows: 1, maxRows: 4 }} value={line.text} disabled={busy} onChange={(event) => edit(line.no, (current) => ({ ...current, text: event.target.value }))} />
                                    {line.asrText && line.asrText !== line.text ? <small>识别原文：{line.asrText}</small> : null}
                                    {line.review ? <small className="fastai-redraw-warn">{line.review}</small> : null}
                                </div>
                            ),
                        },
                        {
                            title: "标记",
                            width: 150,
                            render: (_, line) => (
                                <div className="fastai-redraw-tags">
                                    {line.uncertain ? (
                                        <Tooltip title={line.reasons?.join("；")}>
                                            <Tag color="warning">待核对</Tag>
                                        </Tooltip>
                                    ) : null}
                                    {DIFF_LABEL[line.diff] && !line.dismissed ? <Tag color={DIFF_LABEL[line.diff].color}>{DIFF_LABEL[line.diff].text}</Tag> : null}
                                    {line.delivery && line.delivery !== "onscreen" ? <Tag>{line.delivery === "offscreen" ? "画外" : line.delivery === "inner" ? "内心" : line.delivery}</Tag> : null}
                                </div>
                            ),
                        },
                        {
                            title: "",
                            width: 120,
                            render: (_, line) => (
                                <div className="fastai-redraw-tags">
                                    {(DIFF_LABEL[line.diff] || line.uncertain) && !line.dismissed ? (
                                        <Button type="link" size="small" disabled={busy || dirty} onClick={() => void act(() => dismissRedrawLineDiff(project.id, line.no, project.linesVersion))}>
                                            已核对
                                        </Button>
                                    ) : null}
                                    <Button
                                        type="link"
                                        size="small"
                                        danger
                                        disabled={busy}
                                        onClick={() => {
                                            setLines((prev) => prev.filter((item) => item.no !== line.no));
                                            setDirty(true);
                                        }}
                                    >
                                        删除
                                    </Button>
                                </div>
                            ),
                        },
                    ]}
                />
            )}
            <VersionsDrawer open={versionsOpen} onClose={() => setVersionsOpen(false)} project={project} busy={busy || dirty} act={act} />
        </div>
    );
}

function VersionsDrawer({ open, onClose, project, busy, act }: { open: boolean; onClose: () => void } & PanelProps) {
    const versions = useQuery({ queryKey: ["redraw-fastai", "versions", project.id, project.linesVersion], queryFn: ({ signal }) => getRedrawLineVersions(project.id, signal), enabled: open });
    return (
        <AppDrawer title="台词历史版本" open={open} onClose={onClose} width={520}>
            <ul className="fastai-redraw-list">
                {(versions.data ?? []).map((version) => (
                    <li key={version.id}>
                        <div>
                            <strong>第 {version.version} 版</strong> <span className="fastai-redraw-muted">{new Date(version.createdAt).toLocaleString("zh-CN")}</span>
                            <p>{version.summary || version.reason}</p>
                        </div>
                        {version.version !== project.linesVersion ? (
                            <Button size="small" disabled={busy} onClick={() => void act(() => restoreRedrawLines(project.id, version.version, project.linesVersion), `已回退到第 ${version.version} 版`)}>
                                回退到此版本
                            </Button>
                        ) : (
                            <Tag>当前</Tag>
                        )}
                    </li>
                ))}
            </ul>
        </AppDrawer>
    );
}

const ATTACHMENTS: { kind: RedrawAttachmentKind; slot: "threeView" | "roleVideo" | "voiceSample"; name: string }[] = [
    { kind: "three_view", slot: "threeView", name: "三视图" },
    { kind: "role_video", slot: "roleVideo", name: "角色视频" },
    { kind: "voice_sample", slot: "voiceSample", name: "试读音" },
];

/** 角色附件（P5）：三视图（正面、侧面、背面全身）、角色视频（设定图首帧转身一周）、试读音（按声音档案合成）。 */
function ThreeViewRow({ project, asset, busy, act }: PanelProps & { asset: RedrawAsset }) {
    return (
        <div className="fastai-redraw-voice">
            {ATTACHMENTS.map(({ kind, slot, name }) => {
                const view = asset.design?.[slot];
                const url = view?.resourceId ? resourceFileUrl(view.resourceId) : "";
                return (
                    <span key={kind} className="fastai-redraw-voice">
                        {url && kind === "three_view" ? (
                            <a href={url} target="_blank" rel="noreferrer">
                                <img className="fastai-redraw-three-view" src={url} alt={`${asset.name} 三视图`} loading="lazy" />
                            </a>
                        ) : null}
                        {url && kind === "role_video" ? <video className="fastai-redraw-three-view" src={url} controls preload="metadata" /> : null}
                        {url && kind === "voice_sample" ? <audio src={url} controls preload="none" /> : null}
                        {view?.state === "running" ? <Tag color="processing">{name}生成中</Tag> : null}
                        {view?.state === "failed" ? (
                            <Tag color="error" title={view.error}>
                                {name}失败
                            </Tag>
                        ) : null}
                        <Button size="small" type="link" disabled={busy || view?.state === "running"} onClick={() => void act(() => generateRedrawAttachment(project.id, asset.id, kind), `已开始生成${name}，稍后刷新查看`)}>
                            {url ? `重出${name}` : `出${name}`}
                        </Button>
                    </span>
                );
            })}
        </div>
    );
}

/** 角色声音参考：试听、从原片重截、上传、删除（§18.7）。 */
function VoiceRefRow({ project, asset, busy, act }: PanelProps & { asset: RedrawAsset }) {
    const fileRef = useRef<HTMLInputElement>(null);
    return (
        <div className="fastai-redraw-voice">
            <input
                ref={fileRef}
                type="file"
                accept="audio/*"
                hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    void act(async () => {
                        const resource = await uploadResourceFile(file, "audio", { fileName: file.name });
                        return setRedrawVoiceRef(project.id, asset.id, resource.id);
                    }, "已换成上传的声音");
                }}
            />
            {asset.voiceRefResourceId ? <audio src={resourceFileUrl(asset.voiceRefResourceId)} controls preload="none" aria-label={`${asset.name} 的声音参考`} /> : <span className="fastai-redraw-muted">还没有声音参考</span>}
            <Button
                size="small"
                type="link"
                disabled={busy || (!asset.lineCount && !asset.key.startsWith("cast."))}
                onClick={() =>
                    void act(async () => {
                        const result = await extractRedrawVoiceRefs(project.id, asset.id);
                        if (result.missing.length) throw new Error("原片里没有这个角色 3 秒以上的干净台词，可以上传音频");
                        return result.project;
                    }, "已从原片截取")
                }
            >
                {asset.voiceRefResourceId ? "重截" : "从原片截取"}
            </Button>
            <Button size="small" type="link" disabled={busy} onClick={() => fileRef.current?.click()}>
                上传
            </Button>
            {asset.voiceRefResourceId ? (
                <Button size="small" type="link" danger disabled={busy} onClick={() => void act(() => setRedrawVoiceRef(project.id, asset.id, ""), "已删除声音参考")}>
                    删除
                </Button>
            ) : null}
        </div>
    );
}

function AssetsPanel({ project, busy, act }: PanelProps) {
    const { modal, message } = App.useApp();
    const [editing, setEditing] = useState<{ asset?: RedrawAsset; input: RedrawAssetInput } | null>(null);
    const [charactersOnly, setCharactersOnly] = useState(true);
    const [picked, setPicked] = useState<string[]>([]);
    const dedupeStep = project.steps.find((step) => step.name === "dedupe");
    const dedupe = useQuery({
        queryKey: ["redraw-fastai", "dedupe", project.id, dedupeStep?.finishedAt],
        queryFn: ({ signal }) => getRedrawDedupe(project.id, signal),
        enabled: dedupeStep?.status === "done",
    });

    const saveAsset = async () => {
        if (!editing) return;
        const ok = await act(() => (editing.asset ? updateRedrawAsset(project.id, editing.asset.id, editing.input) : createRedrawAsset(project.id, editing.input)), "已保存");
        if (ok) setEditing(null);
    };
    const mergeInto = (asset: RedrawAsset) => {
        let target = "";
        modal.confirm({
            title: `把「${asset.name}」合并到…`,
            content: (
                <Select
                    style={{ width: "100%" }}
                    placeholder="选择保留的资产"
                    options={project.assets.filter((item) => item.type === asset.type && item.id !== asset.id).map((item) => ({ value: item.id, label: item.name }))}
                    onChange={(value) => (target = value)}
                />
            ),
            okText: "合并（不可撤回）",
            cancelText: "取消",
            onOk: () => (target ? act(() => mergeRedrawAsset(project.id, asset.id, target), "已合并") : Promise.reject(new Error("请选择保留的资产"))),
        });
    };

    return (
        <div className="fastai-redraw-panel">
            <div className="fastai-redraw-row">
                <Button disabled={busy} onClick={() => setEditing({ input: { type: "character", name: "" } })}>
                    新建资产
                </Button>
                <Button disabled={busy || project.assets.length < 2} onClick={() => void act(() => requestRedrawAction(project.id, "dedupe", charactersOnly), "已开始 AI 去重")}>
                    AI 去重
                </Button>
                <Checkbox checked={charactersOnly} onChange={(event) => setCharactersOnly(event.target.checked)}>
                    只查角色
                </Checkbox>
                {dedupeStep?.status === "running" || dedupeStep?.status === "pending" ? <span className="fastai-redraw-muted">AI 去重进行中…</span> : null}
                <span className="fastai-redraw-spacer" />
                <Button
                    disabled={busy || !project.assets.some((asset) => asset.type === "character" && !asset.voiceRefResourceId)}
                    title="从原片里给还没有声音参考的角色各截一段 3 到 8 秒的干净台词"
                    onClick={() =>
                        void act(async () => {
                            const result = await extractRedrawVoiceRefs(project.id);
                            if (result.missing.length) message.info(`没找到干净片段：${result.missing.join("、")}，可以上传音频`);
                            return result.project;
                        }, "已补齐声音参考")
                    }
                >
                    一键补齐声音
                </Button>
            </div>
            {dedupe.data?.length ? (
                <div className="fastai-redraw-dedupe">
                    <strong>AI 合并建议（勾选后合并，合并不可撤回）</strong>
                    <Checkbox.Group value={picked} onChange={(values) => setPicked(values as string[])}>
                        {dedupe.data.map((group) => (
                            <Checkbox key={group.keepKey} value={group.keepKey}>
                                {ASSET_TYPE_LABEL[group.type]}：{group.names.join("、")} → 保留「{group.keepName}」（{Math.round(group.confidence * 100)}%）
                                {group.evidence ? <small className="fastai-redraw-muted"> {group.evidence}</small> : null}
                            </Checkbox>
                        ))}
                    </Checkbox.Group>
                    <Button
                        type="primary"
                        size="small"
                        disabled={busy || !picked.length}
                        onClick={() =>
                            void act(() => applyRedrawDedupe(project.id, picked), "已合并").then((ok) => {
                                if (ok) setPicked([]);
                            })
                        }
                    >
                        合并选中的 {picked.length} 组
                    </Button>
                </div>
            ) : null}
            {(["character", "scene", "prop"] as RedrawAssetType[]).map((type) => {
                const assets = project.assets.filter((asset) => asset.type === type);
                if (!assets.length) return null;
                return (
                    <div key={type}>
                        <h3 className="fastai-redraw-subhead">
                            {ASSET_TYPE_LABEL[type]}（{assets.length}）
                        </h3>
                        <div className="fastai-redraw-assets">
                            {assets.map((asset) => (
                                <article key={asset.id} className="fastai-redraw-asset" data-redraw-asset={asset.name}>
                                    <header>
                                        <strong>{asset.name}</strong>
                                        <button
                                            type="button"
                                            aria-label={`编辑 ${asset.name}`}
                                            disabled={busy}
                                            onClick={() =>
                                                setEditing({
                                                    asset,
                                                    input: { name: asset.name, aliases: asset.aliases, description: asset.description, originalIdentity: asset.originalIdentity, storyRole: asset.storyRole, looks: asset.looks },
                                                })
                                            }
                                        >
                                            <Pencil className="size-3.5" />
                                        </button>
                                        {asset.source === "manual" ? <Tag>手动</Tag> : null}
                                    </header>
                                    {asset.aliases.length ? <p className="fastai-redraw-muted">也叫：{asset.aliases.join("、")}</p> : null}
                                    {asset.description ? <p>{asset.description}</p> : null}
                                    <p className="fastai-redraw-muted">
                                        镜头 {asset.shots.length ? asset.shots.map((shot) => shot + 1).join("、") : "-"}
                                        {type === "character" ? ` · 台词 ${asset.lineCount} 句` : ""}
                                        {asset.asrSpeaker ? ` · 声音 ${asset.asrSpeaker}` : ""}
                                    </p>
                                    {type === "character" ? <VoiceRefRow project={project} asset={asset} busy={busy} act={act} /> : null}
                                    {type === "character" && asset.imageResourceId ? <ThreeViewRow project={project} asset={asset} busy={busy} act={act} /> : null}
                                    <footer>
                                        <Button size="small" type="link" disabled={busy} onClick={() => mergeInto(asset)}>
                                            合并到…
                                        </Button>
                                        <Button size="small" type="link" danger disabled={busy} onClick={() => void act(() => deleteRedrawAsset(project.id, asset.id), "已删除")}>
                                            删除
                                        </Button>
                                    </footer>
                                </article>
                            ))}
                        </div>
                    </div>
                );
            })}
            <AppModal title={editing?.asset ? `编辑「${editing.asset.name}」` : "新建资产"} open={editing !== null} onCancel={() => setEditing(null)} onOk={() => void saveAsset()} okText="保存" cancelText="取消" confirmLoading={busy}>
                {editing ? (
                    <div className="fastai-redraw-form">
                        {!editing.asset ? (
                            <label>
                                <span>类型</span>
                                <Select
                                    value={editing.input.type}
                                    onChange={(value) => setEditing({ ...editing, input: { ...editing.input, type: value } })}
                                    options={(["character", "scene", "prop"] as RedrawAssetType[]).map((value) => ({ value, label: ASSET_TYPE_LABEL[value] }))}
                                />
                            </label>
                        ) : null}
                        <label>
                            <span>名字</span>
                            <Input maxLength={60} value={editing.input.name} onChange={(event) => setEditing({ ...editing, input: { ...editing.input, name: event.target.value } })} />
                        </label>
                        <label>
                            <span>别名（逗号分隔）</span>
                            <Input value={(editing.input.aliases ?? []).join("，")} onChange={(event) => setEditing({ ...editing, input: { ...editing.input, aliases: event.target.value.split(/[,，、]/).map((item) => item.trim()) } })} />
                        </label>
                        <label>
                            <span>身份</span>
                            <Input value={editing.input.originalIdentity} onChange={(event) => setEditing({ ...editing, input: { ...editing.input, originalIdentity: event.target.value } })} />
                        </label>
                        <label>
                            <span>描述</span>
                            <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} value={editing.input.description} onChange={(event) => setEditing({ ...editing, input: { ...editing.input, description: event.target.value } })} />
                        </label>
                    </div>
                ) : null}
            </AppModal>
        </div>
    );
}

function ShotsPanel({ project, busy, act }: PanelProps) {
    const [open, setOpen] = useState<RedrawShot | null>(null);
    const [text, setText] = useState("");
    const [cutsOpen, setCutsOpen] = useState(false);
    const [cuts, setCuts] = useState<number[]>([]);
    const failed = project.shots.filter((shot) => shot.analysisState === "failed").length;

    const openShot = (shot: RedrawShot) => {
        setOpen(shot);
        setText(shot.analysis ? JSON.stringify(shot.analysis, null, 2) : "");
    };
    const openCuts = () => {
        setCuts(project.shots.slice(1).map((shot) => shot.sourceStartMs / 1000));
        setCutsOpen(true);
    };

    return (
        <div className="fastai-redraw-panel">
            <div className="fastai-redraw-row">
                <Button disabled={busy || !failed} onClick={() => void act(() => retryRedrawAnalysis(project.id, { failedOnly: true }), "失败的镜头会重做，点「继续」开始")}>
                    重做失败镜头（{failed}）
                </Button>
                <Button disabled={busy || !project.shots.length} onClick={openCuts}>
                    调整切点
                </Button>
                <span className="fastai-redraw-muted">修改后台词回写及之后的步骤需要重做，点「继续」重新跑</span>
            </div>
            <div className="fastai-redraw-shots">
                {project.shots.map((shot) => (
                    <article key={shot.id} className="fastai-redraw-shot" data-state={shot.analysisState} data-redraw-shot={shot.idx + 1}>
                        <header>
                            <strong>镜头 {shot.idx + 1}</strong>
                            <span className="fastai-redraw-muted">
                                {formatRedrawTime(shot.sourceStartMs / 1000)} – {formatRedrawTime(shot.sourceEndMs / 1000)}
                            </span>
                            {shot.forcedCut ? <Tag color="warning">强制切开</Tag> : null}
                            <Tag color={shot.analysisState === "done" || shot.analysisState === "edited" ? "success" : shot.analysisState === "failed" ? "error" : undefined}>
                                {{ pending: "待分析", submitted: "分析中", done: "已分析", edited: "已手改", failed: "分析不完整" }[shot.analysisState] ?? shot.analysisState}
                            </Tag>
                        </header>
                        {shot.clipResourceId ? <video src={resourceFileUrl(shot.clipResourceId)} controls preload="none" /> : null}
                        {shot.keyframeResourceIds[0] ? <img src={resourceFileUrl(shot.keyframeResourceIds[0])} alt={`镜头 ${shot.idx + 1} 关键帧`} loading="lazy" /> : null}
                        {shot.analysisError ? <p className="fastai-redraw-error">{shot.analysisError}</p> : null}
                        {shot.analysisNotes.length ? <p className="fastai-redraw-muted">{shot.analysisNotes.join("；")}</p> : null}
                        <footer>
                            <Button size="small" type="link" onClick={() => openShot(shot)}>
                                查看分析
                            </Button>
                            <Button size="small" type="link" disabled={busy} onClick={() => void act(() => retryRedrawAnalysis(project.id, { shotIds: [shot.id] }), "这个镜头会重做，点「继续」开始")}>
                                重做分析
                            </Button>
                        </footer>
                    </article>
                ))}
            </div>
            <AppDrawer title={open ? `镜头 ${open.idx + 1} 分析` : ""} open={open !== null} onClose={() => setOpen(null)} width={640}>
                {open ? (
                    <div className="fastai-redraw-form">
                        <strong>识别草稿</strong>
                        <ul className="fastai-redraw-draft">
                            {open.draft.length ? (
                                open.draft.map((line, index) => (
                                    <li key={index}>
                                        {formatRedrawTime(line.start)} {line.speaker ? `[${line.speaker}] ` : ""}
                                        {line.text}
                                    </li>
                                ))
                            ) : (
                                <li className="fastai-redraw-muted">没有识别到台词</li>
                            )}
                        </ul>
                        <strong>分析结果（可直接修改，保存前会校验）</strong>
                        <Input.TextArea className="fastai-redraw-json" autoSize={{ minRows: 12, maxRows: 30 }} value={text} onChange={(event) => setText(event.target.value)} />
                        <Button
                            type="primary"
                            disabled={busy || !text.trim()}
                            onClick={() =>
                                void act(() => saveRedrawShotAnalysis(project.id, open.id, text), "已保存，台词回写需要重做").then((ok) => {
                                    if (ok) setOpen(null);
                                })
                            }
                        >
                            保存分析
                        </Button>
                    </div>
                ) : null}
            </AppDrawer>
            <AppModal
                title="调整切点（秒，整片时间）"
                open={cutsOpen}
                onCancel={() => setCutsOpen(false)}
                okText="保存切点"
                cancelText="取消"
                confirmLoading={busy}
                onOk={() =>
                    void act(
                        () =>
                            saveRedrawCuts(
                                project.id,
                                cuts.filter((value) => Number.isFinite(value)).map((value) => Math.round(value * 1000)),
                            ),
                        "切点已保存，点「继续」重新转码和分析",
                    ).then((ok) => {
                        if (ok) setCutsOpen(false);
                    })
                }
            >
                <p className="fastai-redraw-muted">每个切点是下一个镜头的开始时间。删掉切点即合并相邻镜头，加切点即切开。</p>
                <div className="fastai-redraw-cuts">
                    {cuts.map((value, index) => (
                        <div key={index} className="fastai-redraw-row">
                            <InputNumber min={0} step={0.1} precision={1} value={value} onChange={(next) => setCuts((prev) => prev.map((item, i) => (i === index ? Number(next) : item)))} />
                            <Button type="link" danger size="small" onClick={() => setCuts((prev) => prev.filter((_, i) => i !== index))}>
                                删除
                            </Button>
                        </div>
                    ))}
                    <Button size="small" onClick={() => setCuts((prev) => [...prev, (prev.at(-1) ?? 0) + 5].sort((a, b) => a - b))}>
                        + 加切点
                    </Button>
                </div>
            </AppModal>
        </div>
    );
}

function LogPanel({ project }: { project: RedrawProject }) {
    const entries = [...project.log].reverse();
    return (
        <ul className="fastai-redraw-log">
            {entries.length ? (
                entries.map((entry, index) => (
                    <li key={index} data-level={entry.level}>
                        <time>{new Date(entry.at).toLocaleTimeString("zh-CN")}</time>
                        <span>{entry.text}</span>
                    </li>
                ))
            ) : (
                <li className="fastai-redraw-muted">还没有日志</li>
            )}
        </ul>
    );
}

function CallsPanel({ projectId }: { projectId: string }) {
    const calls = useQuery({ queryKey: ["redraw-fastai", "calls", projectId], queryFn: ({ signal }) => getRedrawCalls(projectId, signal), refetchInterval: 10_000 });
    const [openId, setOpenId] = useState("");
    const detail = useQuery({ queryKey: ["redraw-fastai", "call", projectId, openId], queryFn: ({ signal }) => getRedrawCall(projectId, openId, signal), enabled: Boolean(openId) });
    return (
        <>
            <Table<RedrawCall>
                rowKey="id"
                size="small"
                loading={calls.isLoading}
                dataSource={calls.data ?? []}
                pagination={{ pageSize: 50, hideOnSinglePage: true }}
                columns={[
                    { title: "步骤", dataIndex: "step", width: 140 },
                    { title: "模型", dataIndex: "model", width: 180 },
                    {
                        title: "状态",
                        dataIndex: "state",
                        width: 100,
                        render: (value: string, call) => (
                            <Tag color={value === "succeeded" ? "success" : value === "failed" ? "error" : "processing"} title={call.error || undefined}>
                                {value}
                            </Tag>
                        ),
                    },
                    { title: "费用（元）", dataIndex: "costMicrocredits", width: 100, render: (value: number) => (value / 1e6).toFixed(3) },
                    { title: "开始", dataIndex: "startedAt", width: 170, render: (value: string) => new Date(value).toLocaleString("zh-CN") },
                    { title: "错误", dataIndex: "error", ellipsis: true },
                    {
                        title: "",
                        width: 70,
                        render: (_, call) => (
                            <Button type="link" size="small" onClick={() => setOpenId(call.id)}>
                                详情
                            </Button>
                        ),
                    },
                ]}
            />
            <AppDrawer title="调用详情" open={Boolean(openId)} onClose={() => setOpenId("")} width={640}>
                {detail.data ? (
                    <div className="fastai-redraw-form">
                        <p className="fastai-redraw-muted">
                            {detail.data.template} v{detail.data.templateVersion} · {detail.data.idempotencyKey}
                        </p>
                        {detail.data.validation ? <pre className="fastai-redraw-pre">{detail.data.validation}</pre> : null}
                        <pre className="fastai-redraw-pre">{detail.data.output || detail.data.error || "（没有输出）"}</pre>
                    </div>
                ) : null}
            </AppDrawer>
        </>
    );
}

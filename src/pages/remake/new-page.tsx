/** tumeiai: 视频复刻 · 新建作品。原片只有两种来源：上传一个视频，或从自己的素材库选一个视频；开始后解析一路自动跑到合并校对。 */
import { useEffect, useRef, useState } from "react";
import { App, Button, Input, Progress, Radio, Select } from "antd";
import { FileVideo, FolderOpen, Paintbrush, Play, RefreshCw, UploadCloud, X } from "lucide-react";
import { useNavigate } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";
import { WorkbenchAssetPicker } from "@/pages/workbench/workbench-asset-picker";
import { remakeRoute, remakeUpload } from "@/services/api/remake-fastai";
import { resourceFileUrl } from "@/services/api/resources";
import { stageDeviceResources, unavailableDeviceResources } from "@/services/fastai-native/bootstrap";

import { Crumbs, useRemakePage } from "./remake-shared";
import "./remake.css";

type Source = { kind: "upload"; file: File; name: string } | { kind: "library"; resourceId: string; name: string; coverUrl?: string; durationMs?: number };
type Mode = "single_file" | "per_episode";

const VIDEO_ACCEPT = ".mp4,.mov,.mkv,.m4v,.webm";
/** 超过这个时长默认按「整部一个文件」处理（整部剧、电影），更短的默认按单集。 */
const WHOLE_FILE_SECONDS = 15 * 60;

function stripExt(name: string) {
    return name.replace(/\.[^.]+$/, "");
}

export default function RemakeNewPage() {
    const navigate = useNavigate();
    const { message } = App.useApp();
    const page = useRemakePage("/new");
    const [source, setSource] = useState<Source | null>(null);
    const [duration, setDuration] = useState<number | null>(null);
    const [title, setTitle] = useState("");
    const [form, setForm] = useState("series");
    const [mode, setMode] = useState<Mode>("per_episode");
    const [modeTouched, setModeTouched] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [progress, setProgress] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [phase, setPhase] = useState("");

    const choose = (next: Source | null) => {
        setSource(next);
        // 素材库里记过时长的先直接显示，视频元数据读出来后再校正。
        setDuration(next?.kind === "library" && next.durationMs ? next.durationMs / 1000 : null);
        setModeTouched(false);
        if (next) setTitle((old) => old || stripExt(next.name));
    };

    // 时长出来后按时长预选「整部一个文件 / 这部只有 1 集」，用户改过就不再覆盖。
    useEffect(() => {
        if (modeTouched || duration === null) return;
        setMode(duration > WHOLE_FILE_SECONDS || form === "film" ? "single_file" : "per_episode");
    }, [duration, form, modeTouched]);

    if (page.isLoading)
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取" />
            </WorkspacePage>
        );
    if (page.isError || !page.data)
        return (
            <WorkspacePage>
                <WorkspaceErrorState description={page.error instanceof Error ? page.error.message : "页面暂时无法读取。"} onRetry={() => void page.refetch()} />
            </WorkspacePage>
        );
    const exts: string = page.data.exts ?? "";

    const submit = async () => {
        if (!source) return message.warning("请先上传一个视频，或从素材库选择一个视频");
        setBusy(true);
        try {
            const fields = { title, form, mode };
            let redirect: string | undefined;
            if (source.kind === "upload") {
                setPhase("正在上传");
                setProgress(0);
                const r = await remakeUpload("/new", [{ field: "videos", file: source.file }], fields, (loaded, total) => total && setProgress(Math.round((loaded / total) * 100)));
                redirect = r.redirect;
            } else {
                // 客户端里只存在本机的素材，先上传暂存副本，服务器才能读到原件；浏览器里什么都不做。
                // 原件已丢失或在别的电脑上时这里就说明原因，不等服务器拒绝。
                setPhase("正在准备素材");
                const unavailable = (await unavailableDeviceResources([source.resourceId]))[source.resourceId];
                if (unavailable) throw new Error(`「${source.name}」${unavailable}`);
                await stageDeviceResources([source.resourceId]);
                setPhase("正在从素材库读取视频");
                const r = await remakeUpload("/new", [], { ...fields, resource_id: source.resourceId, resource_name: source.name });
                redirect = r.redirect;
            }
            navigate(remakeRoute(redirect));
        } catch (e) {
            message.error(e instanceof Error ? e.message : "新建失败");
        } finally {
            setBusy(false);
            setProgress(null);
            setPhase("");
        }
    };

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: "新建" }]} />
            <PageHeader
                title="新建作品"
                description="放入一个原片视频，点「开始」后自动跑完预处理、全片解析、分集解析和合并校对；整部一个文件时只在切集点处停下等你确认。"
                actions={
                    <Button icon={<Paintbrush size={16} />} onClick={() => navigate("/remake/repaint")}>
                        用原片和效果参考新建重绘
                    </Button>
                }
            />
            <section className="remake-panel remake-new-single">
                <h2>原片</h2>
                {source ? (
                    <SourceCard
                        source={source}
                        duration={duration}
                        onDuration={setDuration}
                        disabled={busy}
                        onReplace={() => (source.kind === "library" ? setPickerOpen(true) : document.getElementById("remake-new-file")?.click())}
                        onRemove={() => choose(null)}
                    />
                ) : (
                    <div className="remake-new-sources">
                        <VideoDropzone disabled={busy} onPick={(file) => choose({ kind: "upload", file, name: file.name })} />
                        <button type="button" className="remake-new-library" disabled={busy} onClick={() => setPickerOpen(true)}>
                            <FolderOpen size={28} aria-hidden />
                            <strong>从素材库选择</strong>
                            <span className="remake-muted remake-small">选一个你素材库里的视频</span>
                        </button>
                    </div>
                )}
                <input
                    id="remake-new-file"
                    type="file"
                    accept={VIDEO_ACCEPT}
                    className="sr-only"
                    disabled={busy}
                    onChange={(event) => {
                        const file = pickVideo(event.target.files);
                        event.target.value = "";
                        if (file) choose({ kind: "upload", file, name: file.name });
                    }}
                />
                <p className="remake-muted remake-small">支持 {exts}，一次一个视频。其他格式（ts、flv、avi）请先转成 mp4。</p>

                <div className="remake-field">
                    <Radio.Group
                        value={mode}
                        onChange={(e) => {
                            setMode(e.target.value);
                            setModeTouched(true);
                        }}
                    >
                        <Radio value="single_file">整部一个文件</Radio>
                        <Radio value="per_episode">这部只有 1 集</Radio>
                    </Radio.Group>
                    <p className="remake-hint">整部剧或电影选「整部一个文件」，全片解析会按「第 X 集」标题卡和剧情（电影按场次）提出切点，确认后再切分。默认按时长选：超过 15 分钟算整部。</p>
                </div>
                <div className="remake-form-grid">
                    <label className="remake-field">
                        <span>片名</span>
                        <Input value={title} placeholder="留空则用文件名" onChange={(e) => setTitle(e.target.value)} />
                    </label>
                    <label className="remake-field">
                        <span>类型</span>
                        <Select
                            value={form}
                            onChange={setForm}
                            options={[
                                { value: "series", label: "短剧" },
                                { value: "film", label: "电影" },
                            ]}
                        />
                    </label>
                </div>
                {busy && phase ? (
                    <div className="remake-field">
                        <span className="remake-muted remake-small">{phase}…</span>
                        {progress !== null ? <Progress percent={progress} /> : null}
                    </div>
                ) : null}
                <div className="remake-actions">
                    <Button type="primary" icon={<Play size={16} />} loading={busy} disabled={!source} onClick={() => void submit()}>
                        开始
                    </Button>
                </div>
            </section>
            <WorkbenchAssetPicker
                open={pickerOpen}
                accept={["video"]}
                maxCount={1}
                slotName="原片视频"
                eyebrow="视频复刻"
                emptyDescription="素材库里还没有视频。可以直接用左边的「上传视频」，或先在画布、生成任务里把视频存进素材库。"
                onClose={() => setPickerOpen(false)}
                onPick={([picked]) => {
                    if (picked) choose({ kind: "library", resourceId: picked.resourceId, name: picked.name, coverUrl: picked.coverUrl, durationMs: picked.durationMs });
                }}
            />
        </WorkspacePage>
    );
}

function pickVideo(list: FileList | null): File | null {
    const exts = VIDEO_ACCEPT.split(",");
    return Array.from(list ?? []).find((file) => exts.some((ext) => file.name.toLowerCase().endsWith(ext))) ?? null;
}

function formatDuration(seconds: number) {
    const s = Math.round(seconds);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rest = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
}

/** 选好的原片：首帧、名称、时长、来源；可更换、移除。 */
function SourceCard({ source, duration, onDuration, disabled, onReplace, onRemove }: { source: Source; duration: number | null; onDuration: (seconds: number) => void; disabled: boolean; onReplace: () => void; onRemove: () => void }) {
    const [src, setSrc] = useState<string | null>(null);
    const [previewFailed, setPreviewFailed] = useState(false);
    const video = useRef<HTMLVideoElement>(null);
    useEffect(() => {
        setPreviewFailed(false);
        if (source.kind === "library") {
            setSrc(`${resourceFileUrl(source.resourceId)}#t=0.1`);
            return;
        }
        const url = URL.createObjectURL(source.file);
        setSrc(`${url}#t=0.1`);
        return () => URL.revokeObjectURL(url);
    }, [source]);
    return (
        <div className="remake-new-source">
            <div className="remake-new-thumb">
                {src && !previewFailed ? (
                    <video
                        ref={video}
                        src={src}
                        preload="metadata"
                        muted
                        playsInline
                        onLoadedMetadata={() => {
                            const d = video.current?.duration;
                            if (d && Number.isFinite(d)) onDuration(d);
                        }}
                        onError={() => setPreviewFailed(true)}
                    />
                ) : source.kind === "library" && source.coverUrl ? (
                    <img src={source.coverUrl} alt="" />
                ) : (
                    <FileVideo size={28} aria-hidden />
                )}
            </div>
            <div className="remake-new-source-info">
                <strong title={source.name}>{source.name}</strong>
                <span className="remake-muted remake-small">
                    {source.kind === "upload" ? `本地上传 · ${(source.file.size / 1048576).toFixed(1)} MB` : "素材库"}
                    {duration !== null ? ` · ${formatDuration(duration)}` : ""}
                </span>
            </div>
            <div className="remake-new-source-actions">
                <Button size="small" icon={<RefreshCw size={14} />} disabled={disabled} onClick={onReplace}>
                    更换
                </Button>
                <Button size="small" type="text" icon={<X size={14} />} disabled={disabled} onClick={onRemove} aria-label="移除原片" />
            </div>
        </div>
    );
}

/** 上传区：整块可点击选择一个视频，也可把视频拖进来。 */
function VideoDropzone({ onPick, disabled }: { onPick: (file: File) => void; disabled: boolean }) {
    const [dragging, setDragging] = useState(false);
    return (
        <label
            className={`remake-dropzone${dragging ? " is-dragging" : ""}${disabled ? " is-disabled" : ""}`}
            onDragOver={(event) => {
                event.preventDefault();
                if (!disabled) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                const file = disabled ? null : pickVideo(event.dataTransfer.files);
                if (file) onPick(file);
            }}
        >
            <input
                type="file"
                accept={VIDEO_ACCEPT}
                className="sr-only"
                disabled={disabled}
                onChange={(event) => {
                    const file = pickVideo(event.target.files);
                    event.target.value = "";
                    if (file) onPick(file);
                }}
            />
            <UploadCloud className="remake-dropzone-icon" size={32} aria-hidden />
            <strong>上传视频</strong>
            <span className="remake-muted remake-small">点击选择，或把一个视频拖到这里</span>
        </label>
    );
}

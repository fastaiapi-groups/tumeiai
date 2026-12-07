/** tumeiai: 视频复刻 · 新建作品（上传原片，或从服务器 inbox 选）。放入原片后自动预处理，接着做全片解析。 */
import { useState } from "react";
import { App, Button, Checkbox, Input, Progress, Radio, Select } from "antd";
import { FileVideo, Inbox, Paintbrush, Upload, UploadCloud } from "lucide-react";
import { useNavigate } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";
import { remakePost, remakeRoute, remakeUpload } from "@/services/api/remake-fastai";

import { Crumbs, Notice, useRemakePage } from "./remake-shared";
import "./remake.css";

type Common = { title: string; form: string; mode: string };

export default function RemakeNewPage() {
    const navigate = useNavigate();
    const { message } = App.useApp();
    const page = useRemakePage("/new");
    const [files, setFiles] = useState<File[]>([]);
    const [up, setUp] = useState<Common>({ title: "", form: "series", mode: "single_file" });
    const [progress, setProgress] = useState<number | null>(null);
    const [picked, setPicked] = useState<string[]>([]);
    const [box, setBox] = useState<Common & { move: boolean }>({ title: "", form: "series", mode: "single_file", move: false });
    const [busy, setBusy] = useState(false);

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
    const d = page.data;
    const inbox: Array<{ name: string; size: number }> = d.inbox ?? [];

    const submitUpload = async () => {
        if (!files.length) return message.warning("请选择视频文件");
        setBusy(true);
        setProgress(0);
        try {
            const r = await remakeUpload(
                "/new",
                files.map((file) => ({ field: "videos", file })),
                { title: up.title, form: up.form, mode: files.length === 1 ? up.mode : "per_episode" },
                (loaded, total) => total && setProgress(Math.round((loaded / total) * 100)),
            );
            navigate(remakeRoute(r.redirect));
        } catch (e) {
            message.error(e instanceof Error ? e.message : "上传失败");
        } finally {
            setBusy(false);
            setProgress(null);
        }
    };

    const submitInbox = async () => {
        if (!picked.length) return message.warning("请在 inbox 里勾选至少一个视频");
        setBusy(true);
        try {
            const r = await remakePost("/new/inbox", { files: picked, title: box.title, form: box.form, mode: picked.length === 1 ? box.mode : "per_episode", move: box.move });
            navigate(remakeRoute(r.redirect));
        } catch (e) {
            message.error(e instanceof Error ? e.message : "新建失败");
        } finally {
            setBusy(false);
        }
    };

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: "新建" }]} />
            <PageHeader
                title="新建作品"
                description="放入原片后会自动预处理，接着做全片解析。"
                actions={
                    <Button icon={<Paintbrush size={16} />} onClick={() => navigate("/remake/repaint")}>
                        用原片和效果参考新建重绘
                    </Button>
                }
            />
            <div className="remake-grid-two">
                <section className="remake-panel">
                    <h2>上传视频</h2>
                    <p className="remake-muted remake-small">多个文件 = 每集一个，按文件名里的集号排序；支持 {d.exts}。其他格式（ts、flv、avi）请先转成 mp4。</p>
                    <VideoDropzone files={files} onChange={setFiles} disabled={busy} />
                    {files.length === 1 ? <ModeChoice value={up.mode} onChange={(mode) => setUp({ ...up, mode })} /> : null}
                    <CommonFields value={up} onChange={(v) => setUp({ ...up, ...v })} />
                    {progress !== null ? <Progress percent={progress} /> : null}
                    <div className="remake-actions">
                        <Button type="primary" icon={<Upload size={16} />} loading={busy && progress !== null} onClick={() => void submitUpload()} disabled={busy}>
                            上传并新建
                        </Button>
                    </div>
                </section>
                <section className="remake-panel">
                    <h2>从 inbox 选择</h2>
                    <p className="remake-muted remake-small">
                        大文件不用走浏览器：把视频放进服务器的 <code>{d.inbox_dir}</code>，刷新本页即可看到。
                    </p>
                    {inbox.length ? (
                        <>
                            <Checkbox.Group className="remake-checklist" value={picked} onChange={(v) => setPicked(v as string[])} options={inbox.map((f) => ({ value: f.name, label: `${f.name}（${(f.size / 1048576).toFixed(1)} MB）` }))} />
                            {picked.length === 1 ? <ModeChoice value={box.mode} onChange={(mode) => setBox({ ...box, mode })} /> : null}
                            <CommonFields value={box} onChange={(v) => setBox({ ...box, ...v })} />
                            <Checkbox checked={box.move} onChange={(e) => setBox({ ...box, move: e.target.checked })}>
                                建好后把文件从 inbox 移走（省一份磁盘空间）
                            </Checkbox>
                            <div className="remake-actions">
                                <Button type="primary" icon={<Inbox size={16} />} onClick={() => void submitInbox()} disabled={busy}>
                                    用所选文件新建
                                </Button>
                            </div>
                        </>
                    ) : (
                        <Notice>inbox 里还没有视频。</Notice>
                    )}
                </section>
            </div>
        </WorkspacePage>
    );
}

function ModeChoice({ value, onChange }: { value: string; onChange: (v: string) => void }) {
    return (
        <div className="remake-field">
            <Radio.Group value={value} onChange={(e) => onChange(e.target.value)}>
                <Radio value="single_file">整部一个文件</Radio>
                <Radio value="per_episode">这部只有 1 集</Radio>
            </Radio.Group>
            <p className="remake-hint">只选了一个文件：整部剧或电影选「整部一个文件」，全片解析会按「第 X 集」标题卡和剧情（电影按场次）提出切点，确认后再切分。</p>
        </div>
    );
}

function CommonFields({ value, onChange }: { value: Common; onChange: (v: Partial<Common>) => void }) {
    return (
        <div className="remake-form-grid">
            <label className="remake-field">
                <span>片名</span>
                <Input value={value.title} placeholder="留空则用文件名" onChange={(e) => onChange({ title: e.target.value })} />
            </label>
            <label className="remake-field">
                <span>类型</span>
                <Select
                    value={value.form}
                    onChange={(form) => onChange({ form })}
                    options={[
                        { value: "series", label: "短剧" },
                        { value: "film", label: "电影" },
                    ]}
                />
            </label>
        </div>
    );
}

const VIDEO_ACCEPT = ".mp4,.mov,.mkv,.m4v,.webm";

/** 原片上传区：整块可点击选择文件，也可把视频拖进来；选中后列出文件名和大小。 */
function VideoDropzone({ files, onChange, disabled }: { files: File[]; onChange: (files: File[]) => void; disabled: boolean }) {
    const [dragging, setDragging] = useState(false);
    const accept = (list: FileList | null) => {
        const exts = VIDEO_ACCEPT.split(",");
        const picked = Array.from(list ?? []).filter((file) => exts.some((ext) => file.name.toLowerCase().endsWith(ext)));
        if (picked.length) onChange(picked);
    };
    return (
        <label
            className={`remake-dropzone${dragging ? " is-dragging" : ""}${files.length ? " has-files" : ""}${disabled ? " is-disabled" : ""}`}
            onDragOver={(event) => {
                event.preventDefault();
                if (!disabled) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                if (!disabled) accept(event.dataTransfer.files);
            }}
        >
            <input type="file" multiple accept={VIDEO_ACCEPT} className="sr-only" disabled={disabled} onChange={(event) => accept(event.target.files)} />
            <UploadCloud className="remake-dropzone-icon" size={32} aria-hidden />
            <strong>{files.length ? `已选 ${files.length} 个视频，点击可重新选择` : "点击选择视频，或把视频拖到这里"}</strong>
            {files.length ? (
                <ul className="remake-dropzone-files">
                    {files.map((file) => (
                        <li key={`${file.name}-${file.size}`}>
                            <FileVideo size={14} aria-hidden />
                            <span>{file.name}</span>
                            <small>{(file.size / 1048576).toFixed(1)} MB</small>
                        </li>
                    ))}
                </ul>
            ) : (
                <span className="remake-muted remake-small">可一次选多个文件</span>
            )}
        </label>
    );
}

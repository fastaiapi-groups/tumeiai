/**
 * 新建重绘：原片、风格参考（可选）、名称、时长、目标要求。文件怎么选由宿主决定（网页用 <input type=file>，
 * manju-studio 用本机文件对话框），表单只拿到宿主给的「文件句柄」并在提交时原样交回。
 */
import { useState, type ReactNode } from "react";

export type PickedFile<H = unknown> = { name: string; handle: H; sizeBytes?: number };

export type RepaintCreateValues<H> = {
    source: PickedFile<H>;
    style: PickedFile<H> | null;
    title: string;
    duration: number;
    instruction: string;
};

export type RepaintCreateFormProps<H> = {
    defaultInstruction: string;
    /** 选文件：返回 null 表示取消。 */
    pickFile: (kind: "source" | "style") => Promise<PickedFile<H> | null>;
    onSubmit: (values: RepaintCreateValues<H>) => Promise<void>;
    /** 提交按钮旁的计费说明，例如「按主站积分扣费」「费用记在你的 new-api 账户」。 */
    billingNote?: ReactNode;
    submitLabel?: string;
};

const MAX_DURATION = 120;

export function RepaintCreateForm<H>({ defaultInstruction, pickFile, onSubmit, billingNote, submitLabel = "上传并开始重绘" }: RepaintCreateFormProps<H>) {
    const [source, setSource] = useState<PickedFile<H> | null>(null);
    const [style, setStyle] = useState<PickedFile<H> | null>(null);
    const [title, setTitle] = useState("");
    const [duration, setDuration] = useState(20);
    const [instruction, setInstruction] = useState(defaultInstruction);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const durationOk = duration > 0 && duration <= MAX_DURATION;
    const canSubmit = !!source && durationOk && instruction.trim().length > 0 && !busy;

    async function choose(kind: "source" | "style") {
        setError(null);
        try {
            const f = await pickFile(kind);
            if (f) (kind === "source" ? setSource : setStyle)(f);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }

    async function submit() {
        if (!source || !canSubmit) return;
        setBusy(true);
        setError(null);
        try {
            await onSubmit({ source, style, title: title.trim(), duration, instruction: instruction.trim() });
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="dk-repaint dk-stack">
            <label className="dk-field">
                <span className="dk-label">原始视频</span>
                <span className="dk-row">
                    <button type="button" className="dk-btn" onClick={() => void choose("source")} disabled={busy}>
                        {source ? "重新选择" : "选择视频"}
                    </button>
                    <span className="dk-muted">{source ? source.name : "支持 mp4、mov、mkv、m4v、webm"}</span>
                </span>
            </label>
            <label className="dk-field">
                <span className="dk-label">风格参考视频（可选）</span>
                <span className="dk-row">
                    <button type="button" className="dk-btn" onClick={() => void choose("style")} disabled={busy}>
                        {style ? "重新选择" : "选择视频"}
                    </button>
                    {style ? (
                        <>
                            <span className="dk-muted">{style.name}</span>
                            <button type="button" className="dk-link" onClick={() => setStyle(null)} disabled={busy}>
                                不用参考
                            </button>
                        </>
                    ) : (
                        <span className="dk-muted">只作为目标画风参考；不传就按下面的目标要求定画风</span>
                    )}
                </span>
            </label>
            <label className="dk-field">
                <span className="dk-label">名称</span>
                <input className="dk-input" value={title} maxLength={200} placeholder="视频重绘" onChange={(e) => setTitle(e.target.value)} disabled={busy} />
            </label>
            <label className="dk-field">
                <span className="dk-label">重绘时长（秒，从原片开头起，最多 {MAX_DURATION}）</span>
                <input className="dk-input dk-input-short" type="number" min={1} max={MAX_DURATION} step={1} value={duration} onChange={(e) => setDuration(Number(e.target.value))} disabled={busy} aria-invalid={!durationOk} />
            </label>
            <label className="dk-field">
                <span className="dk-label">目标要求</span>
                <textarea className="dk-input" rows={3} maxLength={4000} value={instruction} onChange={(e) => setInstruction(e.target.value)} disabled={busy} />
            </label>
            {error ? <div className="dk-notice dk-danger">{error}</div> : null}
            <div className="dk-row">
                <button type="button" className="dk-btn dk-primary" onClick={() => void submit()} disabled={!canSubmit}>
                    {busy ? "正在上传…" : submitLabel}
                </button>
                {billingNote ? <span className="dk-muted dk-small">{billingNote}</span> : null}
            </div>
        </div>
    );
}

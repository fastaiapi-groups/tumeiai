// fastai: 「不满意，纠错重做」（精准转绘和画风宫格版）：说清哪里不对，AI 对照原片找原因、改提示词再重做，先看费用。
import { useQuery } from "@tanstack/react-query";
import { Button, Checkbox, Input, Tag } from "antd";
import { useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import type { RedrawShot } from "@/services/api/redraw-fastai";
import { correctRedrawShot, getRedrawCorrectionPlan } from "@/services/api/redraw-studio-fastai";

import { redrawErrorText, type RedrawPanelProps } from "./fastai-redraw-shared";

const yuan = (micro: number) => (micro ? `约 ${(micro / 1e6).toFixed(micro < 1e4 ? 3 : 2)} 元` : "还没有可参考的费用");

export function CorrectShotButton({ project, shot, busy, act }: RedrawPanelProps & { shot: RedrawShot }) {
    const [open, setOpen] = useState(false);
    const [problems, setProblems] = useState<string[]>([]);
    const [note, setNote] = useState("");
    const plan = useQuery({ queryKey: ["redraw-fastai", "correct", project.id, shot.id, shot.videoResourceId], queryFn: ({ signal }) => getRedrawCorrectionPlan(project.id, shot.id, signal), enabled: open });
    const ready = problems.length > 0 || !!note.trim();
    return (
        <>
            <Button
                size="small"
                disabled={busy || !shot.videoResourceId}
                onClick={() => {
                    setProblems([]);
                    setNote("");
                    setOpen(true);
                }}
            >
                不满意，纠错重做
            </Button>
            <AppModal
                open={open}
                title={`镜头 ${shot.idx + 1} 纠错重做`}
                okText="对照原片并重做"
                cancelText="取消"
                okButtonProps={{ disabled: busy || !ready || !plan.data }}
                onCancel={() => setOpen(false)}
                onOk={async () => {
                    if (await act(() => correctRedrawShot(project.id, shot.id, { problems, note: note.trim() }), "已开始对照原片找原因，改好提示词后自动重做")) setOpen(false);
                }}
            >
                <div className="fastai-redraw-form">
                    <p className="fastai-redraw-muted">说说这个镜头哪里不对。AI 会对照原片和生成的视频找出原因、改好提示词，再重新生成，不是随便重抽一次。现在的视频会留在历史版本里。</p>
                    <Checkbox.Group className="fastai-redraw-problems" value={problems} onChange={(value) => setProblems(value as string[])} options={plan.data?.problems ?? []} />
                    <label>
                        <span>补充一句（可不填）</span>
                        <Input.TextArea rows={3} maxLength={400} placeholder="比如：3 秒左右应该是红裙女生在说话，现在是男生在说" value={note} onChange={(event) => setNote(event.target.value)} />
                    </label>
                    {plan.isError ? <p className="fastai-redraw-error">{redrawErrorText(plan.error)}</p> : null}
                    {plan.data ? (
                        <div className="fastai-redraw-boxed">
                            {plan.data.items.map((item) => (
                                <div key={item.label} className="fastai-redraw-row">
                                    <span>{item.label}</span>
                                    <span className="fastai-redraw-spacer" />
                                    <span>{yuan(item.microcredits)}</span>
                                </div>
                            ))}
                            <div className="fastai-redraw-row">
                                <strong>合计</strong>
                                <span className="fastai-redraw-spacer" />
                                <strong>
                                    {yuan(plan.data.totalMicrocredits)}
                                    {plan.data.maxMicrocredits > plan.data.totalMicrocredits ? `，最多${yuan(plan.data.maxMicrocredits)}` : ""}
                                </strong>
                            </div>
                        </div>
                    ) : null}
                </div>
            </AppModal>
        </>
    );
}

/** 上一次纠错的进度、原因和改法。 */
export function CorrectionNote({ shot }: { shot: RedrawShot }) {
    const job = shot.precise?.correction;
    if (!job) return null;
    if (job.state === "queued" || job.state === "diagnosed") {
        return (
            <p className="fastai-redraw-muted">
                <Tag color="processing">纠错中</Tag>正在对照原片找原因，改好提示词后自动重做
            </p>
        );
    }
    if (job.state === "failed") return <p className="fastai-redraw-error">上次纠错没做成，视频没有动：{job.error}</p>;
    const result = job.result;
    if (!result) return null;
    const fixes = [
        result.redraw_grid ? `重画新宫格：${result.grid_fix}` : "",
        result.beats?.length ? `改了 ${result.beats.length} 段画面描述` : "",
        Object.keys(result.delivery ?? {}).length ? "改了台词语气和快慢" : "",
        ...(result.constraints ?? []).map((text) => `要求：${text}`),
    ].filter(Boolean);
    return (
        <details className="fastai-redraw-muted">
            <summary>
                上次纠错：找到 {result.diagnosis.length} 个原因，{result.redraw_grid ? "重画了新宫格和视频" : "改好提示词后重出了视频"}
            </summary>
            <ol className="fastai-redraw-script">
                {result.diagnosis.map((item, index) => (
                    <li key={index}>
                        {item.problem}
                        {item.cause ? <small className="fastai-redraw-block">原因：{item.cause}</small> : null}
                    </li>
                ))}
            </ol>
            <p>改法</p>
            <ul className="fastai-redraw-script">
                {fixes.map((text) => (
                    <li key={text}>{text}</li>
                ))}
            </ul>
        </details>
    );
}

// fastai: 剧本工作台（画风转绘第 3 步）：状态、按要求改写、检查问题逐条处理、历史版本和撤回、推荐译名。
import { useQuery } from "@tanstack/react-query";
import { App, Button, Checkbox, Input, Select, Tag } from "antd";
import { useEffect, useState } from "react";

import { AppDrawer } from "@/components/ui/product/app-drawer";
import { AppModal } from "@/components/ui/product/app-modal";
import { confirmRedrawCast, type RedrawProject } from "@/services/api/redraw-fastai";
import {
    applyRedrawNames,
    checkRedrawScript,
    decideRedrawIssues,
    getRedrawScriptVersion,
    listRedrawScriptVersions,
    polishRedrawScript,
    restoreRedrawScript,
    rewriteRedrawScript,
    suggestRedrawNames,
    type RedrawClipChange,
} from "@/services/api/redraw-studio-fastai";

import { redrawCastNamer, redrawErrorText, type RedrawPanelProps } from "./fastai-redraw-shared";

const REASON: Record<string, string> = { generate: "生成剧本", review: "检查后自动修改", polish: "按要求改写", manual: "手动修改", restore: "恢复旧版本", baseline: "修改前的剧本" };
const SMOOTH = "理顺剧本：让每句台词通顺、口语化、符合说话人身份，前后称呼一致，动作和台词对得上；不改剧情走向，不增减镜头，台词长度和原来相近。";

/** 剧本里用的镜头编号（shot_001 一类）转成页面上的「镜头 1」。 */
function shotName(project: RedrawProject, shotId: string) {
    const shot = project.shots.find((item) => item.script?.shot_id === shotId || item.id === shotId);
    return shot ? `镜头 ${shot.idx + 1}` : shotId;
}

export function ClipChanges({ project, changes }: { project: RedrawProject; changes: RedrawClipChange[] }) {
    if (!changes.length) return <p className="fastai-redraw-muted">和前一版没有差别。</p>;
    const named = redrawCastNamer(project);
    return (
        <ul className="fastai-redraw-changes">
            {changes.map((change, index) => (
                <li key={index}>
                    <strong>
                        {shotName(project, change.shotId)} · {change.field}
                    </strong>
                    {change.before ? <del>{named(change.before)}</del> : null}
                    {change.after ? <ins>{named(change.after)}</ins> : <span className="fastai-redraw-muted">（删掉了）</span>}
                </li>
            ))}
        </ul>
    );
}

export function ScriptStudioPanel({ project, busy, act }: RedrawPanelProps) {
    const { modal } = App.useApp();
    const [polish, setPolish] = useState<{ instruction: string; shotIds: string[] } | null>(null);
    const [versionsOpen, setVersionsOpen] = useState(false);
    const [picked, setPicked] = useState<number[]>([]);
    const [note, setNote] = useState("");
    const creative = project.creative;
    const last = creative?.polish;
    const issues = creative?.issues ?? [];
    const scripted = project.shots.filter((shot) => shot.script);
    const ready = project.steps.find((step) => step.name === "segment_script")?.status === "done";
    const waiting = project.steps.find((step) => step.name === "confirm_cast")?.status === "waiting_user";
    const open = issues.map((issue, index) => ({ issue, index })).filter(({ issue }) => !issue.applied && !issue.decision);
    const checking = project.actions?.find((step) => step.name === "check_script");
    const chosen = picked.filter((index) => open.some((item) => item.index === index));

    if (!creative?.cast) return <p className="fastai-redraw-muted">确认台词后先生成人物表，再写二创剧本。</p>;
    const decide = async (list: number[], decision: "accept" | "keep") => {
        if (await act(() => decideRedrawIssues(project.id, list, decision, decision === "accept" ? note : ""), decision === "accept" ? "已开始按建议改" : "已保留原样")) {
            setPicked([]);
            setNote("");
        }
    };
    return (
        <div className="fastai-redraw-panel">
            <div className="fastai-redraw-row">
                <Button
                    disabled={busy || !ready}
                    onClick={() =>
                        modal.confirm({
                            title: "重新写二创剧本？",
                            content: "人物表不变，全部镜头的剧本重写，之后的分镜和视频也要重做。现在的剧本会留在历史版本里。",
                            okText: "重新写",
                            cancelText: "取消",
                            onOk: () => act(() => rewriteRedrawScript(project.id), "已开始重写"),
                        })
                    }
                >
                    重新写二创剧本
                </Button>
                <Button disabled={busy || !ready} onClick={() => void act(() => polishRedrawScript(project.id, SMOOTH, []), "已开始理顺")}>
                    AI 理顺剧本
                </Button>
                <Button disabled={busy || !ready} onClick={() => setPolish({ instruction: "", shotIds: [] })}>
                    按要求改写
                </Button>
                <Button disabled={busy || !ready} onClick={() => void act(() => checkRedrawScript(project.id), "已开始检查")}>
                    AI 检查剧本
                </Button>
                <Button disabled={busy || !ready} onClick={() => void act(() => restoreRedrawScript(project.id, 0), "已撤回上一步")}>
                    撤回上一步
                </Button>
                <Button onClick={() => setVersionsOpen(true)}>历史版本</Button>
                <span className="fastai-redraw-spacer" />
                {waiting ? (
                    <Button type="primary" disabled={busy} onClick={() => void act(() => confirmRedrawCast(project.id), "已确认，开始出设定图和视频")}>
                        确认人物与剧本
                    </Button>
                ) : null}
            </div>
            {last ? (
                <section className="fastai-redraw-boxed fastai-redraw-panel" aria-label="AI 这次改了什么">
                    <div className="fastai-redraw-row">
                        <strong>AI 这次改了什么</strong>
                        {last.state === "running" ? <Tag color="processing">改写中</Tag> : null}
                        {last.state === "failed" ? <Tag color="error">没改成</Tag> : null}
                        {last.state === "unchanged" ? <span className="fastai-redraw-tag">没有改动</span> : null}
                        {last.state === "done" ? <Tag color="success">改了 {last.changes?.length ?? 0} 处</Tag> : null}
                        <span className="fastai-redraw-muted">{new Date(last.at).toLocaleString("zh-CN")}</span>
                    </div>
                    <p className="fastai-redraw-muted">要求：{last.instruction === SMOOTH ? "理顺剧本" : last.instruction || "按检查建议修改"}</p>
                    {last.error ? <p className="fastai-redraw-error">{last.error}</p> : null}
                    {last.state === "unchanged" ? <p>AI 看完后没有改任何一句，剧本还是原来的。可以把要求写得更具体再试。</p> : null}
                    {last.state === "done" ? <ClipChanges project={project} changes={last.changes ?? []} /> : null}
                </section>
            ) : null}
            <NameSuggestions project={project} busy={busy} act={act} />
            <section className="fastai-redraw-panel">
                <h3 className="fastai-redraw-subtitle">
                    检查结果（{issues.length}，待处理 {open.length}）
                </h3>
                {checking?.status === "running" ? <p className="fastai-redraw-muted">正在检查…</p> : null}
                {issues.length ? null : <p className="fastai-redraw-muted">没有发现问题。</p>}
                <ul className="fastai-redraw-issues">
                    {issues.map((issue, index) => {
                        const todo = !issue.applied && !issue.decision;
                        return (
                            <li key={index} data-level={issue.level} className="fastai-redraw-issue">
                                {todo ? (
                                    <Checkbox
                                        aria-label={`选中第 ${index + 1} 个问题`}
                                        checked={picked.includes(index)}
                                        disabled={busy}
                                        onChange={(event) => setPicked((prev) => (event.target.checked ? [...prev, index] : prev.filter((item) => item !== index)))}
                                    />
                                ) : null}
                                {issue.level === "major" ? <Tag color="error">重大</Tag> : <span className="fastai-redraw-tag">一般</span>}
                                <span className="fastai-redraw-issue-text">
                                    {issue.shot_ids.map((id) => shotName(project, id)).join("、")}：{issue.problem}
                                    {issue.suggestion ? `。建议：${issue.suggestion}` : ""}
                                </span>
                                {issue.applied ? <Tag color="success">已自动修改 {issue.applied} 处</Tag> : null}
                                {issue.decision === "accepted" ? <Tag color="success">已按建议改</Tag> : null}
                                {issue.decision === "kept" ? <span className="fastai-redraw-tag">保留原样</span> : null}
                                {todo ? (
                                    <>
                                        <Button size="small" type="link" disabled={busy} onClick={() => void decide([index], "accept")}>
                                            按建议改
                                        </Button>
                                        <Button size="small" type="link" disabled={busy} onClick={() => void decide([index], "keep")}>
                                            保留原样
                                        </Button>
                                    </>
                                ) : null}
                            </li>
                        );
                    })}
                </ul>
                {open.length ? (
                    <div className="fastai-redraw-row">
                        <Input className="fastai-redraw-note" maxLength={300} placeholder="补充要求（可不填），比如：只改台词，不动动作" value={note} onChange={(event) => setNote(event.target.value)} />
                        <Button disabled={busy || !chosen.length} onClick={() => void decide(chosen, "accept")}>
                            改选中的 {chosen.length} 个
                        </Button>
                        <Button disabled={busy || !chosen.length} onClick={() => void decide(chosen, "keep")}>
                            保留选中的
                        </Button>
                        <Button disabled={busy} onClick={() => setPicked(open.map((item) => item.index))}>
                            全选
                        </Button>
                    </div>
                ) : null}
            </section>
            <AppModal
                open={!!polish}
                title="按要求改写剧本"
                okText="开始改写"
                cancelText="取消"
                okButtonProps={{ disabled: busy || !polish?.instruction.trim() }}
                onCancel={() => setPolish(null)}
                onOk={async () => polish && (await act(() => polishRedrawScript(project.id, polish.instruction, polish.shotIds), "已开始改写")) && setPolish(null)}
            >
                {polish ? (
                    <div className="fastai-redraw-form">
                        <label>
                            <span>要怎么改</span>
                            <Input.TextArea rows={4} maxLength={1000} placeholder="例如：女主说话更强势，少用感叹号" value={polish.instruction} onChange={(event) => setPolish({ ...polish, instruction: event.target.value })} />
                        </label>
                        <label>
                            <span>改哪些镜头（不选就是整集）</span>
                            <Select mode="multiple" allowClear value={polish.shotIds} onChange={(shotIds) => setPolish({ ...polish, shotIds })} options={scripted.map((shot) => ({ value: shot.id, label: `镜头 ${shot.idx + 1}` }))} />
                        </label>
                        <p className="fastai-redraw-muted">改完会列出每处改动，不满意可以撤回。改动的镜头要重出分镜和视频。</p>
                    </div>
                ) : null}
            </AppModal>
            <ScriptVersionsDrawer open={versionsOpen} onClose={() => setVersionsOpen(false)} project={project} busy={busy} act={act} />
        </div>
    );
}

function NameSuggestions({ project, busy, act }: RedrawPanelProps) {
    const list = project.creative?.nameSuggestions ?? [];
    const signature = list.map((item) => `${item.from}=${item.to}`).join("|");
    const [names, setNames] = useState<Record<string, string>>({});
    const [off, setOff] = useState<string[]>([]);
    useEffect(() => {
        setNames({});
        setOff([]);
    }, [signature]);
    const step = project.actions?.find((item) => item.name === "suggest_names");
    const keep = project.settings.localization?.direction === "keep";
    if (keep) return null;
    const entries = list.filter((item) => !off.includes(item.from)).map((item) => ({ from: item.from, to: (names[item.from] ?? item.to).trim() }));
    return (
        <section className="fastai-redraw-boxed fastai-redraw-panel" aria-label="译名">
            <div className="fastai-redraw-row">
                <strong>人物译名</strong>
                <span className="fastai-redraw-muted">按选的地区和语言推荐新名字，勾选后替换人物表和剧本里的名字</span>
                <span className="fastai-redraw-spacer" />
                {step?.status === "running" ? <Tag color="processing">推荐中</Tag> : null}
                <Button size="small" disabled={busy} onClick={() => void act(() => suggestRedrawNames(project.id), "已开始推荐")}>
                    AI 推荐译名
                </Button>
            </div>
            {step?.error ? <p className="fastai-redraw-error">{step.error}</p> : null}
            {list.length ? (
                <>
                    {list.map((item) => (
                        <div key={item.from} className="fastai-redraw-row">
                            <Checkbox checked={!off.includes(item.from)} onChange={(event) => setOff((prev) => (event.target.checked ? prev.filter((name) => name !== item.from) : [...prev, item.from]))}>
                                {item.from}
                            </Checkbox>
                            <span aria-hidden>→</span>
                            <Input className="fastai-redraw-name-input" size="small" maxLength={40} aria-label={`${item.from} 的新名字`} value={names[item.from] ?? item.to} onChange={(event) => setNames({ ...names, [item.from]: event.target.value })} />
                            {item.reason ? <span className="fastai-redraw-muted">{item.reason}</span> : null}
                        </div>
                    ))}
                    <div className="fastai-redraw-row">
                        <Button size="small" type="primary" disabled={busy || !entries.some((entry) => entry.to)} onClick={() => void act(() => applyRedrawNames(project.id, entries), "已换上新名字")}>
                            用选中的名字
                        </Button>
                    </div>
                </>
            ) : null}
        </section>
    );
}

function ScriptVersionsDrawer({ open, onClose, project, busy, act }: { open: boolean; onClose: () => void } & RedrawPanelProps) {
    const [view, setView] = useState(0);
    const versions = useQuery({ queryKey: ["redraw-fastai", "script-versions", project.id, project.updatedAt], queryFn: ({ signal }) => listRedrawScriptVersions(project.id, signal), enabled: open });
    const detail = useQuery({ queryKey: ["redraw-fastai", "script-version", project.id, view], queryFn: ({ signal }) => getRedrawScriptVersion(project.id, view, signal), enabled: open && view > 0 });
    return (
        <AppDrawer title="剧本历史版本" open={open} onClose={onClose} width={560}>
            {versions.isError ? <p className="fastai-redraw-error">{redrawErrorText(versions.error)}</p> : null}
            {versions.data?.length === 0 ? <p className="fastai-redraw-muted">还没有历史版本。剧本写好后，每次修改都会存一版。</p> : null}
            <ul className="fastai-redraw-list">
                {(versions.data ?? []).map((version) => (
                    <li key={version.id} className="fastai-redraw-version">
                        <div>
                            <strong>第 {version.version} 版</strong> <span className="fastai-redraw-muted">{new Date(version.createdAt).toLocaleString("zh-CN")}</span>
                            <p>
                                {REASON[version.reason] ?? version.reason}
                                {version.summary ? `：${version.summary}` : ""}
                            </p>
                            {view === version.version ? (
                                detail.isError ? (
                                    <p className="fastai-redraw-error">{redrawErrorText(detail.error)}</p>
                                ) : detail.data ? (
                                    <ClipChanges project={project} changes={detail.data.changes ?? []} />
                                ) : (
                                    <p className="fastai-redraw-muted">正在读取…</p>
                                )
                            ) : null}
                        </div>
                        <div className="fastai-redraw-row">
                            <Button size="small" type="link" onClick={() => setView(view === version.version ? 0 : version.version)}>
                                {view === version.version ? "收起" : "看改动"}
                            </Button>
                            {version.current ? (
                                <span className="fastai-redraw-tag">当前</span>
                            ) : (
                                <Button size="small" disabled={busy} onClick={() => void act(() => restoreRedrawScript(project.id, version.version), `已恢复到第 ${version.version} 版`)}>
                                    恢复这一版
                                </Button>
                            )}
                        </div>
                    </li>
                ))}
            </ul>
        </AppDrawer>
    );
}

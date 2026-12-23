// fastai: 画风宫格版的「改名与翻译」：角色改名（含一键起名、台词里提到的其他人）、逐句译文。
import { useQuery } from "@tanstack/react-query";
import { App, Button, Input, Segmented, Table, Tag } from "antd";
import { useEffect, useMemo, useRef, useState } from "react";

import { applyRedrawNames, getRedrawLocalLines, saveRedrawLocalLines, suggestRedrawNames, translateRedrawLocalLines, type RedrawLocalLine } from "@/services/api/redraw-studio-fastai";

import { redrawErrorText, redrawLanguageLabel, redrawSpeechUnits, type RedrawPanelProps } from "./fastai-redraw-shared";

export function GridLocalPanel(props: RedrawPanelProps) {
    return (
        <div className="fastai-redraw-panel">
            <GridNames {...props} />
            <GridLines {...props} />
        </div>
    );
}

function GridNames({ project, busy, act }: RedrawPanelProps) {
    const { message } = App.useApp();
    const [draft, setDraft] = useState<Record<string, string>>({});
    const [extra, setExtra] = useState("");
    const [added, setAdded] = useState<string[]>([]);
    const saved = useMemo(() => new Map((project.settings.localization?.glossary ?? []).map((item) => [item.from, item.to])), [project.settings.localization?.glossary]);
    const suggestions = project.creative?.nameSuggestions ?? [];
    const signature = suggestions.map((item) => `${item.from}=${item.to}`).join("|");
    const seen = useRef(signature);
    useEffect(() => {
        // 新的起名结果只填进输入框，点「保存改名」才生效。
        if (seen.current === signature) return;
        seen.current = signature;
        setDraft((prev) => ({ ...prev, ...Object.fromEntries(suggestions.map((item) => [item.from, item.to])) }));
    }, [signature, suggestions]);

    const characters = project.assets.filter((asset) => asset.type === "character" && !asset.key.startsWith("cast.")).map((asset) => asset.name);
    const names = [...new Set([...characters, ...saved.keys(), ...added])].filter(Boolean);
    const valueOf = (name: string) => draft[name] ?? saved.get(name) ?? "";
    const changed = names.filter((name) => valueOf(name).trim() !== (saved.get(name) ?? ""));
    const step = project.actions?.find((item) => item.name === "suggest_names");
    const add = () => {
        const name = extra.trim();
        if (!name) return;
        if (names.includes(name)) return void message.info("这个名字已经在表里");
        setAdded((prev) => [...prev, name]);
        setExtra("");
    };
    return (
        <section className="fastai-redraw-boxed fastai-redraw-panel" aria-label="角色改名">
            <div className="fastai-redraw-row">
                <strong>角色改名</strong>
                <span className="fastai-redraw-muted">台词和字幕里的旧名字会换成新名字，留空就是不改。保存后，台词里用到这个名字的镜头会重出视频</span>
                <span className="fastai-redraw-spacer" />
                {step?.status === "running" || step?.status === "pending" ? <Tag color="processing">起名中</Tag> : null}
                <Button size="small" disabled={busy || !characters.length} onClick={() => void act(() => suggestRedrawNames(project.id), "已开始起名，好了会填进下面")}>
                    一键起名
                </Button>
                <Button
                    size="small"
                    type="primary"
                    disabled={busy || !changed.length}
                    onClick={async () => {
                        const entries = changed.map((from) => ({ from, to: valueOf(from).trim() }));
                        if (await act(() => applyRedrawNames(project.id, entries), "改名已保存")) setDraft({});
                    }}
                >
                    保存改名
                </Button>
            </div>
            {step?.error ? <p className="fastai-redraw-error">{step.error}</p> : null}
            {names.length ? null : <p className="fastai-redraw-muted">画面分析完成后，这里列出识别到的角色。</p>}
            <div className="fastai-redraw-grid">
                {names.map((name) => (
                    <label key={name}>
                        <span>
                            {name}
                            {characters.includes(name) ? "" : "（台词里提到的）"}
                        </span>
                        <Input maxLength={40} placeholder="不改" disabled={busy} aria-label={`${name} 的新名字`} value={valueOf(name)} onChange={(event) => setDraft((prev) => ({ ...prev, [name]: event.target.value }))} />
                    </label>
                ))}
            </div>
            <div className="fastai-redraw-row">
                <Input className="fastai-redraw-name-input" size="small" maxLength={40} placeholder="台词里提到的其他人" aria-label="要改的其他名字" value={extra} onChange={(event) => setExtra(event.target.value)} onPressEnter={add} />
                <Button size="small" disabled={!extra.trim()} onClick={add}>
                    加一个名字
                </Button>
            </div>
        </section>
    );
}

function GridLines({ project, busy, act }: RedrawPanelProps) {
    const loc = project.settings.localization;
    const source = project.settings.language || "zh";
    const languages = [...new Set([loc?.dialogueLanguage, loc?.subtitleLanguage])].filter((value): value is string => !!value && value !== source);
    const [picked, setPicked] = useState("");
    const language = languages.includes(picked) ? picked : languages[0];
    if (!language) {
        return (
            <section className="fastai-redraw-boxed fastai-redraw-panel" aria-label="台词翻译">
                <strong>台词翻译</strong>
                <p className="fastai-redraw-muted">台词和字幕都用原语言，不用翻译。要换语言，先在右上角「画风设置」里选台词语言或字幕语言。</p>
            </section>
        );
    }
    return (
        <section className="fastai-redraw-boxed fastai-redraw-panel" aria-label="台词翻译">
            {languages.length > 1 ? <Segmented value={language} onChange={setPicked} options={languages.map((value) => ({ value, label: `${redrawLanguageLabel(value)}（${value === loc?.dialogueLanguage ? "台词" : "字幕"}）` }))} /> : null}
            <LineTable key={language} project={project} busy={busy} act={act} language={language} spoken={language === loc?.dialogueLanguage} />
        </section>
    );
}

function LineTable({ project, busy, act, language, spoken }: RedrawPanelProps & { language: string; spoken: boolean }) {
    const { modal } = App.useApp();
    const [draft, setDraft] = useState<Record<string, string>>({});
    const view = useQuery({ queryKey: ["redraw-fastai", "local-lines", project.id, language, project.updatedAt], queryFn: ({ signal }) => getRedrawLocalLines(project.id, language, signal), placeholderData: (previous) => previous });
    const job = view.data?.job;
    const applied = useRef("");
    useEffect(() => {
        // 翻译结果先放进表格，用户保存后才生效。
        if (job?.state !== "done" || !job.texts || applied.current === job.at) return;
        applied.current = job.at;
        setDraft((prev) => ({ ...prev, ...job.texts }));
    }, [job]);

    if (view.isError) return <p className="fastai-redraw-error">{redrawErrorText(view.error)}</p>;
    const lines = view.data?.lines ?? [];
    const textOf = (line: RedrawLocalLine) => draft[line.id] ?? line.text;
    const tooLong = (line: RedrawLocalLine) => spoken && redrawSpeechUnits(textOf(line), language) > line.maxUnits;
    const changed = lines.filter((line) => textOf(line).trim() !== line.text);
    const long = lines.filter(tooLong);
    const missing = lines.filter((line) => line.source.trim() && !textOf(line).trim());
    const rendered = new Set(project.shots.filter((shot) => shot.videoResourceId).map((shot) => shot.idx));
    const redo = spoken ? [...new Set(changed.map((line) => line.shot))].filter((shot) => rendered.has(shot)).length : 0;
    const estimate = view.data?.estimateMicrocredits ?? 0;
    const translate = (ids: string[], shorten: boolean, done: string) =>
        void act(() => translateRedrawLocalLines(project.id, { language, ids, shorten, current: Object.fromEntries(lines.filter((line) => ids.includes(line.id)).map((line) => [line.id, textOf(line)])) }), done);
    const save = async () => {
        if (await act(() => saveRedrawLocalLines(project.id, language, Object.fromEntries(changed.map((line) => [line.id, textOf(line)]))), "译文已保存")) setDraft({});
    };
    return (
        <>
            <div className="fastai-redraw-row">
                <strong>
                    译成{redrawLanguageLabel(language)}（{spoken ? "台词" : "字幕"}）
                </strong>
                <span className="fastai-redraw-muted">
                    {lines.length} 句{missing.length ? `，${missing.length} 句还没有译文（出片前会自动翻译）` : ""}
                    {long.length ? `，${long.length} 句偏长` : ""}
                </span>
                <span className="fastai-redraw-spacer" />
                {job?.state === "running" ? <Tag color="processing">{job.shorten ? "缩短中" : "翻译中"}</Tag> : null}
                <Button size="small" disabled={busy || !lines.length} onClick={() => translate([], false, "已开始翻译，好了会填进表格")}>
                    AI 翻译全部台词{estimate ? (estimate < 1e4 ? "（不到 1 分钱）" : `（约 ${(estimate / 1e6).toFixed(2)} 元）`) : ""}
                </Button>
                <Button
                    size="small"
                    disabled={busy || !long.length}
                    onClick={() =>
                        translate(
                            long.map((line) => line.id),
                            true,
                            "已开始缩短",
                        )
                    }
                >
                    一键缩短超长
                </Button>
                <Button size="small" disabled={!changed.length} onClick={() => setDraft({})}>
                    放弃修改
                </Button>
                <Button
                    size="small"
                    type="primary"
                    disabled={busy || !changed.length}
                    onClick={() =>
                        redo ? modal.confirm({ title: "保存译文？", content: `改动的 ${changed.length} 句涉及 ${redo} 个已出片的镜头，继续后会重出这些视频并扣费；其它镜头保留。`, okText: "保存", cancelText: "取消", onOk: save }) : void save()
                    }
                >
                    保存译文{changed.length ? `（${changed.length} 句）` : ""}
                </Button>
            </div>
            {job?.state === "failed" ? (
                <p className="fastai-redraw-error" role="alert">
                    翻译失败：{job.error}
                </p>
            ) : null}
            <Table<RedrawLocalLine>
                rowKey="id"
                size="small"
                loading={view.isLoading}
                dataSource={lines}
                scroll={{ x: 640 }}
                pagination={{ pageSize: 100, hideOnSinglePage: true }}
                locale={{ emptyText: "还没有台词" }}
                columns={[
                    {
                        title: "台词",
                        width: 130,
                        render: (_, line) => (
                            <div className="fastai-redraw-line">
                                <span>
                                    {line.no} {line.speaker}
                                </span>
                                <small className="fastai-redraw-muted">
                                    镜头 {line.shot + 1} · {line.start.toFixed(1)}–{line.end.toFixed(1)} 秒
                                </small>
                            </div>
                        ),
                    },
                    { title: "原文", dataIndex: "source", width: "28%" },
                    {
                        title: "译文",
                        render: (_, line) => (
                            <div className="fastai-redraw-line">
                                <Input.TextArea
                                    autoSize={{ minRows: 1, maxRows: 4 }}
                                    maxLength={500}
                                    aria-label={`${line.no} 的译文`}
                                    placeholder={line.outdated ? "名字改了，要重译" : "还没有译文"}
                                    disabled={busy}
                                    value={textOf(line)}
                                    onChange={(event) => setDraft((prev) => ({ ...prev, [line.id]: event.target.value }))}
                                />
                                {tooLong(line) ? (
                                    <small className="fastai-redraw-warn">
                                        {redrawSpeechUnits(textOf(line), language)} 个字词，这句的时间大约只够念 {line.maxUnits} 个
                                    </small>
                                ) : null}
                            </div>
                        ),
                    },
                    {
                        title: "",
                        width: 116,
                        render: (_, line) => (
                            <>
                                <Button size="small" type="link" disabled={busy || !line.source.trim()} onClick={() => translate([line.id], false, "已开始重译")}>
                                    重译
                                </Button>
                                <Button size="small" type="link" disabled={busy || !textOf(line).trim()} onClick={() => translate([line.id], true, "已开始缩短")}>
                                    缩短
                                </Button>
                            </>
                        ),
                    },
                ]}
            />
        </>
    );
}

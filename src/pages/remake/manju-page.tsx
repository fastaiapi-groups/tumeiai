/** tumeiai: 视频复刻 · 改编成漫剧：把解析出的分镜导入主站漫剧（新建一部，或插到已有漫剧第 X 集前后 / 末尾），可换画风、对白语言，人物改名、改性别。对应 drama 的 manju.html、manju_done.html。 */
import { useState } from "react";
import { App, Button, Checkbox, Input, Radio, Select } from "antd";
import { Film, Upload } from "lucide-react";
import { useParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { WorkspaceErrorState, WorkspaceLoadingState } from "@/components/layout/workspace-state";
import { DRAMA_STYLE_CATEGORIES, DRAMA_STYLES } from "@/lib/drama/drama-styles";
import { remakeGet, remakePost } from "@/services/api/remake-fastai";

import { Crumbs, Notice, useRemakePage } from "./remake-shared";
import "./remake.css";

const LANGUAGES = ["中文普通话", "粤语", "英语", "日语"];
const STYLE_GROUPS = DRAMA_STYLE_CATEGORIES.filter((c) => c.key !== "all" && c.key !== "hot").map((c) => ({
    label: c.label,
    options: DRAMA_STYLES.filter((s) => s.category === c.key).map((s) => ({ value: s.id, label: s.name })),
}));

export default function RemakeManjuPage() {
    const { pid = "" } = useParams();
    const { message } = App.useApp();
    const page = useRemakePage(`/p/${pid}/manju`);
    const [picked, setPicked] = useState<number[] | null>(null);
    const [target, setTarget] = useState<"new" | "existing">("new");
    const [name, setName] = useState<string | null>(null);
    const [dramaId, setDramaId] = useState<string>("");
    const [position, setPosition] = useState("end");
    const [anchor, setAnchor] = useState<string>("");
    const [anchors, setAnchors] = useState<{ value: string; label: string }[]>([]);
    const [anchorHint, setAnchorHint] = useState("");
    const [withCast, setWithCast] = useState(true);
    // 改编：画风、对白语言、人物改名；换画风时默认不带原片参考图，让漫剧按新画风生成
    const [styleId, setStyleId] = useState<string>("");
    const [language, setLanguage] = useState<string>("");
    const [renames, setRenames] = useState<Record<string, string>>({});
    const [genders, setGenders] = useState<Record<string, string>>({});
    const [withImages, setWithImages] = useState(true);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<any>(null);

    if (page.isLoading)
        return (
            <WorkspacePage>
                <WorkspaceLoadingState label="正在读取" />
            </WorkspacePage>
        );
    if (page.isError || !page.data)
        return (
            <WorkspacePage>
                <WorkspaceErrorState description={page.error instanceof Error ? page.error.message : "暂时无法读取。"} onRetry={() => void page.refetch()} />
            </WorkspacePage>
        );
    const d = page.data;
    const p = d.p;
    const episodes: Array<{ n: number; shots: number }> = d.episodes ?? [];
    const dramas: any[] = d.dramas ?? [];
    const characters: Array<{ id: string; name: string; role: string; gender?: string; appearance?: string; voice?: string }> = d.characters ?? [];
    const style = DRAMA_STYLES.find((x) => x.id === styleId);
    const eps = picked ?? episodes.map((e) => e.n);

    const pickDrama = async (id: string) => {
        setDramaId(id);
        setAnchor("");
        setAnchors([]);
        setAnchorHint(id ? "正在读取分集…" : "");
        if (!id) return;
        try {
            const r = await remakeGet<{ episodes: Array<{ id: string; number: number; title?: string }> }>(`/p/${pid}/manju/episodes`, { drama: id });
            setAnchors(r.episodes.map((e) => ({ value: e.id, label: `第 ${e.number} 集${e.title ? `：${e.title}` : ""}` })));
            setAnchorHint(r.episodes.length ? "" : "这部漫剧还没有分集，只能追加到末尾");
        } catch (e) {
            setAnchorHint(`读取失败：${e instanceof Error ? e.message : String(e)}`);
        }
    };

    const submit = async () => {
        setBusy(true);
        try {
            const r = await remakePost<any>(`/p/${pid}/manju`, {
                episodes: eps,
                target,
                name: name ?? p.title,
                drama_id: dramaId,
                position,
                anchor_episode_id: anchor,
                with_cast: withCast ? "1" : "",
                renames: JSON.stringify(Object.fromEntries(Object.entries(renames).filter(([, v]) => v.trim()))),
                genders: JSON.stringify(Object.fromEntries(Object.entries(genders).filter(([id, v]) => v && v !== characters.find((c) => c.id === id)?.gender))),
                style_name: target === "new" ? (style?.name ?? "") : "",
                style_prompt: target === "new" ? (style?.prompt ?? "") : "",
                language: target === "new" ? language : "",
                with_images: withImages ? "1" : "",
            });
            if (r?.result) setDone(r.result);
            else if (r?.msg) message.warning(r.msg);
        } catch (e) {
            message.error(e instanceof Error ? e.message : "导入失败");
        } finally {
            setBusy(false);
        }
    };

    if (done)
        return (
            <WorkspacePage>
                <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: "出片", to: `/remake/${pid}/output` }, { label: "改编成漫剧" }]} />
                <PageHeader
                    title="已导入漫剧"
                    description={`导入了 ${done.episodes} 集${done.cast ? `、${done.cast} 个人物` : ""}${done.scenes ? `、${done.scenes} 个场景` : ""}${done.props ? `、${done.props} 个道具` : ""}${done.images ? `，${done.images} 张参考图` : ""}。${done.bible ? "作品圣经（梗概、基调、画面规则、设定）直接用解析结果，漫剧不再重新提取。" : ""}`}
                />
                {done.warnings?.length ? (
                    <Notice tone="warning">
                        {done.warnings.map((w: string, i: number) => (
                            <div key={i}>{w}</div>
                        ))}
                    </Notice>
                ) : null}
                <p className="remake-small remake-muted">主站会按分镜原文逐镜转录成剧本；新建的漫剧先只跑文本，核对画风和模型后再开始生成。</p>
                <div className="remake-row">
                    {done.url ? (
                        <Button type="primary" icon={<Film size={14} />} href={done.url}>
                            打开这部漫剧
                        </Button>
                    ) : null}
                    <Button onClick={() => setDone(null)}>继续导入</Button>
                </div>
            </WorkspacePage>
        );

    return (
        <WorkspacePage>
            <Crumbs items={[{ label: p.title, to: `/remake/${pid}` }, { label: "出片", to: `/remake/${pid}/output` }, { label: "改编成漫剧" }]} />
            <PageHeader title="改编成漫剧" description="把解析出的每集分镜（镜头、台词与说话人、景别、运镜、时长）放进漫剧，可以换画风、改人物名字和性别，在那边继续生成参考图和视频。导入本身不调模型、不扣积分。" />
            {d.msg ? <Notice tone="warning">{d.msg}</Notice> : null}
            {d.error ? (
                <Notice tone="warning">{d.error}</Notice>
            ) : d.can_edit ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <section className="remake-panel">
                        <h2>选集</h2>
                        <Checkbox.Group value={eps} onChange={(v) => setPicked(v as number[])} options={episodes.map((e) => ({ value: e.n, label: `第 ${e.n} 集（${e.shots} 镜）` }))} />
                        <p className="remake-xs remake-faint" style={{ margin: 0 }}>
                            每集导入为漫剧的一集（分镜原文，主站直接转录）。
                        </p>
                    </section>
                    <section className="remake-panel">
                        <h2>放到哪里</h2>
                        <Radio.Group value={target} onChange={(e) => setTarget(e.target.value)}>
                            <Radio value="new">新建一部漫剧</Radio>
                            <Radio value="existing" disabled={!dramas.length}>
                                放进已有漫剧{!dramas.length ? "（还没有漫剧，或没读到）" : ""}
                            </Radio>
                        </Radio.Group>
                        {target === "new" ? (
                            <label className="remake-field" style={{ maxWidth: 360 }}>
                                <span>漫剧名称</span>
                                <Input maxLength={70} value={name ?? p.title} onChange={(e) => setName(e.target.value)} />
                            </label>
                        ) : (
                            <div className="remake-form-grid">
                                <label className="remake-field">
                                    <span>漫剧</span>
                                    <Select
                                        value={dramaId || undefined}
                                        placeholder="请选择"
                                        onChange={(v) => void pickDrama(v)}
                                        options={dramas.map((x) => ({ value: x.id, label: `${x.name}（${x.episode_count} 集${x.aspect_ratio ? ` · ${x.aspect_ratio}` : ""}）` }))}
                                    />
                                </label>
                                <label className="remake-field">
                                    <span>位置</span>
                                    <Select
                                        value={position}
                                        onChange={setPosition}
                                        options={[
                                            { value: "end", label: "追加到末尾" },
                                            { value: "before", label: "插到第 X 集之前" },
                                            { value: "after", label: "插到第 X 集之后" },
                                        ]}
                                    />
                                </label>
                                {position !== "end" ? (
                                    <label className="remake-field">
                                        <span>第 X 集</span>
                                        <Select value={anchor || undefined} onChange={setAnchor} options={anchors} placeholder="选择分集" />
                                        {anchorHint ? <span className="remake-hint">{anchorHint}</span> : null}
                                    </label>
                                ) : null}
                            </div>
                        )}
                        <p className="remake-xs remake-faint" style={{ margin: 0 }}>
                            新建的漫剧只建档、不开工（先只跑文本），核对画风和模型后再开始；插入已有漫剧时，后面的集号自动顺延。
                        </p>
                    </section>
                    <section className="remake-panel">
                        <h2>改编（可选）</h2>
                        <p className="remake-xs remake-faint" style={{ margin: 0 }}>
                            不填就原样导入。改名会把分镜原文、台词、人物关系和作品圣经里的旧名字一起换掉；改性别会把这个人物外貌、服装、声线里的性别词一起换掉（剧情和台词里的「他 /
                            她」不动）；画风和对白语言写进新漫剧的设置，生成参考图、剧情段视频时按它来。
                        </p>
                        {target === "new" ? (
                            <div className="remake-form-grid">
                                <label className="remake-field">
                                    <span>画风</span>
                                    <Select
                                        allowClear
                                        showSearch
                                        optionFilterProp="label"
                                        placeholder="沿用漫剧默认"
                                        value={styleId || undefined}
                                        onChange={(v?: string) => {
                                            setStyleId(v ?? "");
                                            setWithImages(!v); // 换画风时原片参考图（真人）会把画风带偏，默认不带
                                        }}
                                        options={STYLE_GROUPS}
                                    />
                                </label>
                                <label className="remake-field">
                                    <span>对白语言</span>
                                    <Select allowClear placeholder="中文普通话" value={language || undefined} onChange={(v?: string) => setLanguage(v ?? "")} options={LANGUAGES.map((x) => ({ value: x, label: x }))} />
                                </label>
                            </div>
                        ) : null}
                        {characters.length ? (
                            <div className="remake-manju-cast">
                                {characters.map((c) => {
                                    const g = genders[c.id] ?? (c.gender === "male" || c.gender === "female" ? c.gender : "");
                                    const changed = !!genders[c.id] && genders[c.id] !== c.gender;
                                    return (
                                        <div key={c.id} className="remake-manju-person">
                                            <span className="remake-manju-person-name">
                                                {c.name}
                                                {c.role ? <span className="remake-faint">（{c.role}）</span> : null}
                                            </span>
                                            <Input aria-label={`${c.name} 改名`} maxLength={40} placeholder="改名（不改留空）" value={renames[c.id] ?? ""} onChange={(e) => setRenames({ ...renames, [c.id]: e.target.value })} />
                                            <Radio.Group
                                                aria-label={`${c.name} 性别`}
                                                optionType="button"
                                                size="small"
                                                value={g}
                                                onChange={(e) => setGenders({ ...genders, [c.id]: e.target.value })}
                                                options={[
                                                    { value: "male", label: "男" },
                                                    { value: "female", label: "女" },
                                                ]}
                                            />
                                            {c.appearance || c.voice ? (
                                                <span className="remake-xs remake-faint remake-manju-person-look">
                                                    {changed ? "改性别后会换掉性别词：" : ""}
                                                    {[c.appearance, c.voice && `声线：${c.voice}`].filter(Boolean).join("；")}
                                                </span>
                                            ) : null}
                                        </div>
                                    );
                                })}
                            </div>
                        ) : null}
                    </section>
                    <section className="remake-panel">
                        <Checkbox checked={withCast} onChange={(e) => setWithCast(e.target.checked)}>
                            同时导入人物（外貌、身份、性格、目标、人物关系）、场景、道具；新建时连同梗概、基调、画面规则作为作品圣经，放进已有漫剧时同名设定跳过
                        </Checkbox>
                        {withCast ? (
                            <Checkbox checked={withImages} onChange={(e) => setWithImages(e.target.checked)}>
                                带上原片参考图（换画风时建议不带，让漫剧按新画风生成参考图）
                            </Checkbox>
                        ) : null}
                        <div>
                            <Button type="primary" icon={<Upload size={14} />} loading={busy} disabled={!eps.length || (target === "existing" && (!dramaId || (position !== "end" && !anchor)))} onClick={() => void submit()}>
                                导入
                            </Button>
                        </div>
                    </section>
                </div>
            ) : (
                <Notice>这部剧是导入的数据包，网页上只读，不能从这里导入漫剧。</Notice>
            )}
        </WorkspacePage>
    );
}

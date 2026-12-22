// fastai: 转绘引擎 - 画风转绘（P2）：设置表单、人物表、二创剧本、镜头视频与复核、成片与字幕。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Checkbox, Input, Radio, Select, Table, Tag } from "antd";
import { useMemo, useRef, useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import type { DramaModelOption } from "@/services/api/drama";
import {
    confirmRedrawCast,
    createRedrawLibraryItem,
    getRedrawSRT,
    listRedrawLibrary,
    getRedrawVoiceCheck,
    listRedrawFeedbackProblems,
    submitRedrawFeedback,
    redoRedrawShotVideo,
    uploadRedrawShotVideo,
    regenerateRedrawAssetImage,
    saveRedrawCast,
    saveRedrawCostume,
    saveRedrawShotScript,
    saveRedrawShotStoryboard,
    updateRedrawSettings,
    type RedrawAsset,
    type RedrawCastCharacter,
    type RedrawCastTable,
    type RedrawCostumeProfile,
    type RedrawLocalization,
    type RedrawProject,
    type RedrawScriptClip,
    type RedrawScriptLine,
    type RedrawSettings,
    type RedrawShot,
} from "@/services/api/redraw-fastai";
import { resourceFileUrl, uploadResourceFile } from "@/services/api/resources";

import { EraseAllSubtitlesButton, EraseSubtitleButtons } from "./fastai-redraw-erase";
import { downloadText, formatRedrawDuration, redrawModelKey } from "./fastai-redraw-shared";

const DIRECTIONS = [
    { value: "keep", label: "保留原剧本（只换画风）" },
    { value: "people", label: "换人物" },
    { value: "partial", label: "局部改编" },
    { value: "rewrite", label: "重写剧情" },
    { value: "culture", label: "换国家文化" },
];

const REGIONS = ["", "东亚", "中国", "北美", "欧洲大陆", "东南亚", "中东及北非", "拉丁美洲", "南亚", "非洲"].map((value) => ({ value, label: value || "不变" }));

const LANGUAGES = [
    ["", "原语言"],
    ["zh", "简体中文"],
    ["en", "英语"],
    ["ja", "日语"],
    ["ko", "韩语"],
    ["de", "德语"],
    ["fr", "法语"],
    ["es", "西班牙语"],
    ["pt", "葡萄牙语"],
    ["yue", "粤语"],
    ["id", "印尼语"],
    ["th", "泰语"],
    ["vi", "越南语"],
    ["ar", "阿拉伯语"],
].map(([value, label]) => ({ value, label }));

const RATIOS = ["", "9:16", "16:9", "3:4", "4:3", "1:1"].map((value) => ({ value, label: value || "跟原片" }));
const RESOLUTIONS = ["480p", "720p", "1080p"].map((value) => ({ value, label: value.toUpperCase() }));
const TIER_LABEL: Record<string, string> = { main: "主角", supporting: "配角", extra: "路人" };

export const DEFAULT_LOCALIZATION: RedrawLocalization = {
    direction: "people",
    region: "",
    rename: true,
    appearance: true,
    clothing: true,
    scene: false,
    dialogueLanguage: "",
    linePolicy: "keep",
    subtitleLanguage: "",
    style: { name: "", description: "" },
    review: "auto",
};

/** 旧项目或刚升级的项目，后端给的是全空的设置：空字段用默认值补上。 */
function withLocalizationDefaults(value?: RedrawLocalization): RedrawLocalization {
    if (!value) return DEFAULT_LOCALIZATION;
    return {
        ...value,
        direction: value.direction || DEFAULT_LOCALIZATION.direction,
        linePolicy: value.linePolicy || DEFAULT_LOCALIZATION.linePolicy,
        review: value.review || DEFAULT_LOCALIZATION.review,
        style: value.style ?? DEFAULT_LOCALIZATION.style,
    };
}

function errorText(error: unknown, fallback = "操作失败") {
    return error instanceof Error ? error.message : fallback;
}

type ActFn = (fn: () => Promise<RedrawProject | unknown>, done?: string) => Promise<boolean>;
type PanelProps = { project: RedrawProject; busy: boolean; act: ActFn };

type SettingsFormProps = {
    value: RedrawSettings;
    onChange: (next: RedrawSettings) => void;
    imageOptions: DramaModelOption[];
    videoOptions: DramaModelOption[];
    /** 精准转绘只选画风和模型：台词、剧情、人物都不改。 */
    precise?: boolean;
};

/** 画风转绘"改什么"与出片设置，新建项目和工作台共用。 */
export function LocalizedSettingsForm({ value, onChange, imageOptions, videoOptions, precise = false }: SettingsFormProps) {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const loc = withLocalizationDefaults(value.localization);
    const setLoc = (patch: Partial<RedrawLocalization>) => onChange({ ...value, localization: { ...loc, ...patch } });
    const library = useQuery({ queryKey: ["redraw-fastai", "library", "style"], queryFn: ({ signal }) => listRedrawLibrary("style", signal), staleTime: 60_000 });
    const keep = loc.direction === "keep";

    const saveStyle = async () => {
        if (!loc.style.name.trim() || !loc.style.description.trim()) return message.warning("先填画风名称和描述");
        try {
            const item = await createRedrawLibraryItem({ kind: "style", name: loc.style.name, body: loc.style.description, negative: loc.style.negative });
            setLoc({ style: { ...loc.style, id: item.id } });
            await queryClient.invalidateQueries({ queryKey: ["redraw-fastai", "library", "style"] });
            message.success("已存入我的画风");
        } catch (error) {
            message.error(errorText(error));
        }
    };

    const modelSelect = (options: DramaModelOption[], current: RedrawSettings["imageModel"], key: "imageModel" | "videoModel", placeholder: string) => (
        <Select
            showSearch
            allowClear
            optionFilterProp="label"
            placeholder={placeholder}
            value={redrawModelKey(current) || undefined}
            onChange={(picked) => onChange({ ...value, [key]: options.find((option) => redrawModelKey(option.choice) === picked)?.choice })}
            options={options.map((option) => ({ value: redrawModelKey(option.choice), label: option.priceLabel ? `${option.label} · ${option.priceLabel}` : option.label }))}
        />
    );

    return (
        <div className="fastai-redraw-form">
            <label>
                <span>画风</span>
                <div className="fastai-redraw-row">
                    <Select
                        style={{ minWidth: 240 }}
                        placeholder="从画风库选择"
                        loading={library.isLoading}
                        value={loc.style.id || undefined}
                        onChange={(id) => {
                            const item = library.data?.find((entry) => entry.id === id);
                            if (item) setLoc({ style: { id: item.id, name: item.name, description: item.body, negative: item.negative } });
                        }}
                        options={(library.data ?? []).map((item) => ({ value: item.id, label: item.builtin ? item.name : `${item.name}（我的）` }))}
                    />
                    <Button onClick={() => void saveStyle()} disabled={!!loc.style.id?.startsWith("builtin.")}>
                        存为我的画风
                    </Button>
                </div>
            </label>
            <div className="fastai-redraw-grid">
                <label>
                    <span>画风名称</span>
                    <Input maxLength={60} value={loc.style.name} onChange={(event) => setLoc({ style: { ...loc.style, id: undefined, name: event.target.value } })} />
                </label>
                <label>
                    <span>不要出现（反向描述）</span>
                    <Input maxLength={300} value={loc.style.negative} onChange={(event) => setLoc({ style: { ...loc.style, id: undefined, negative: event.target.value } })} />
                </label>
            </div>
            <label>
                <span>画风描述（3 到 5 句视觉规范）</span>
                <Input.TextArea rows={3} maxLength={800} value={loc.style.description} onChange={(event) => setLoc({ style: { ...loc.style, id: undefined, description: event.target.value } })} />
            </label>
            {precise ? null : (
                <label>
                    <span>二创方向</span>
                    <Radio.Group value={loc.direction} onChange={(event) => setLoc({ direction: event.target.value })} options={DIRECTIONS} />
                </label>
            )}
            {!keep && !precise ? (
                <>
                    <div className="fastai-redraw-row">
                        <Checkbox checked={loc.rename} onChange={(event) => setLoc({ rename: event.target.checked })}>
                            换名字
                        </Checkbox>
                        <Checkbox checked={loc.appearance} onChange={(event) => setLoc({ appearance: event.target.checked })}>
                            换外貌
                        </Checkbox>
                        <Checkbox checked={loc.clothing} onChange={(event) => setLoc({ clothing: event.target.checked })}>
                            换服装
                        </Checkbox>
                        <Checkbox checked={loc.scene} onChange={(event) => setLoc({ scene: event.target.checked })}>
                            换场景
                        </Checkbox>
                    </div>
                    <div className="fastai-redraw-grid">
                        <label>
                            <span>地区（选了会同时换外貌、服装、场景）</span>
                            <Select options={REGIONS} value={loc.region} onChange={(region) => setLoc({ region })} />
                        </label>
                        <label>
                            <span>外貌要求</span>
                            <Input maxLength={300} disabled={!loc.appearance} value={loc.appearanceNote} onChange={(event) => setLoc({ appearanceNote: event.target.value })} />
                        </label>
                        <label>
                            <span>服装要求</span>
                            <Input maxLength={300} disabled={!loc.clothing} value={loc.clothingNote} onChange={(event) => setLoc({ clothingNote: event.target.value })} />
                        </label>
                    </div>
                </>
            ) : null}
            <div className="fastai-redraw-grid">
                {precise ? null : (
                    <>
                        <label>
                            <span>台词语言</span>
                            <Select options={LANGUAGES} value={loc.dialogueLanguage} onChange={(dialogueLanguage) => setLoc({ dialogueLanguage })} />
                        </label>
                        <label>
                            <span>台词处理</span>
                            <Select
                                value={loc.linePolicy}
                                onChange={(linePolicy) => setLoc({ linePolicy })}
                                options={[
                                    { value: "keep", label: "尽量保留原意" },
                                    { value: "localize", label: "本地化改写" },
                                    { value: "shorten", label: "精简" },
                                ]}
                            />
                        </label>
                        <label>
                            <span>字幕语言</span>
                            <Select options={LANGUAGES} value={loc.subtitleLanguage} onChange={(subtitleLanguage) => setLoc({ subtitleLanguage })} />
                        </label>
                        <label>
                            <span>剧本检查</span>
                            <Select
                                value={loc.review}
                                onChange={(review) => setLoc({ review })}
                                options={[
                                    { value: "auto", label: "检查并自动修改" },
                                    { value: "check", label: "只检查，我来改" },
                                    { value: "skip", label: "不检查" },
                                ]}
                            />
                        </label>
                    </>
                )}
                <label>
                    <span>设定图模型</span>
                    {modelSelect(imageOptions, value.imageModel, "imageModel", "自动选择")}
                </label>
                <label>
                    <span>视频模型</span>
                    {modelSelect(videoOptions, value.videoModel, "videoModel", "默认 minimax-h3-xs")}
                </label>
                <label>
                    <span>成片画幅</span>
                    <Select options={RATIOS} value={value.aspectRatio ?? ""} onChange={(aspectRatio) => onChange({ ...value, aspectRatio })} />
                </label>
                <label>
                    <span>视频分辨率</span>
                    <Select options={RESOLUTIONS} value={value.videoResolution || "480p"} onChange={(videoResolution) => onChange({ ...value, videoResolution })} />
                </label>
            </div>
            {precise ? null : (
                <Checkbox checked={!!value.referenceAudio} onChange={(event) => onChange({ ...value, referenceAudio: event.target.checked })}>
                    出片带角色声音参考（实验：最多 3 段原片声音，只借音色）
                </Checkbox>
            )}
            <Checkbox checked={!!value.hedgeSlowVideo} onChange={(event) => onChange({ ...value, hedgeSlowVideo: event.target.checked })}>
                出片明显偏慢且上游还在排队时，再提交一份，先出来的用（会多扣一份费用）
            </Checkbox>
            {precise && value.gridStyle ? (
                <Checkbox checked={!!value.gridStyleDesigns} onChange={(event) => onChange({ ...value, gridStyleDesigns: event.target.checked })}>
                    画风宫格版也出设定图锁定长相（对比测试用）
                </Checkbox>
            ) : null}
            {precise ? (
                <label>
                    <span>成片声音</span>
                    <Select
                        value={value.exportAudio ?? ""}
                        onChange={(exportAudio) => onChange({ ...value, exportAudio })}
                        options={[
                            { value: "", label: value.gridStyle ? "默认（用视频生成的声音）" : "默认（用原片声音）" },
                            { value: "original", label: "原片声音" },
                            { value: "generated", label: "视频生成的声音" },
                        ]}
                    />
                </label>
            ) : null}
            {precise ? null : (
                <label>
                    <span>补充要求</span>
                    <Input.TextArea rows={2} maxLength={500} value={loc.notes} onChange={(event) => setLoc({ notes: event.target.value })} placeholder="可不填，比如：女主更强势，结尾留悬念" />
                </label>
            )}
        </div>
    );
}

/** 工作台里改画风转绘设置：改"改什么"会从人物表重做，改模型或画幅会从分镜重做。 */
export function LocalizedSettingsButton({ project, busy, act, imageOptions, videoOptions }: PanelProps & { imageOptions: DramaModelOption[]; videoOptions: DramaModelOption[] }) {
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState<RedrawSettings>(project.settings);
    const precise = project.mode === "precise";
    return (
        <>
            <Button
                disabled={busy}
                onClick={() => {
                    setDraft(project.settings);
                    setOpen(true);
                }}
            >
                画风设置
            </Button>
            <AppModal
                open={open}
                title={precise ? "精准转绘设置" : "画风转绘设置"}
                width={880}
                okText="保存"
                cancelText="取消"
                onCancel={() => setOpen(false)}
                onOk={async () => {
                    if (await act(() => updateRedrawSettings(project.id, draft), "已保存，受影响的步骤会重做")) setOpen(false);
                }}
            >
                <LocalizedSettingsForm value={draft} onChange={setDraft} imageOptions={imageOptions} videoOptions={videoOptions} precise={precise} />
            </AppModal>
        </>
    );
}

// ---------- 人物表 ----------

export function CastPanel({ project, busy, act }: PanelProps) {
    const cast = project.creative?.cast;
    const [editing, setEditing] = useState<RedrawCastTable | null>(null);
    const [costume, setCostume] = useState<{ asset: RedrawAsset; profile: RedrawCostumeProfile } | null>(null);
    const castAssets = useMemo(() => new Map(project.assets.filter((asset) => asset.key.startsWith("cast.")).map((asset) => [asset.key.slice(5), asset])), [project.assets]);
    const originalName = useMemo(() => new Map(project.assets.map((asset) => [asset.key, asset.name])), [project.assets]);
    const waiting = project.steps.find((step) => step.name === "confirm_cast")?.status === "waiting_user";
    const issues = project.creative?.issues ?? [];

    if (!cast) return <p className="fastai-redraw-muted">确认台词后生成二创人物表。</p>;
    return (
        <div className="fastai-redraw-form">
            <div className="fastai-redraw-row">
                <span className="fastai-redraw-muted">新梗概：{cast.synopsis || "-"}</span>
                <span className="fastai-redraw-spacer" />
                <Button disabled={busy} onClick={() => setEditing(structuredClone(cast))}>
                    修改人物表
                </Button>
                {waiting ? (
                    <Button type="primary" disabled={busy} onClick={() => void act(() => confirmRedrawCast(project.id), "已确认，开始出设定图和视频")}>
                        确认人物与剧本
                    </Button>
                ) : null}
            </div>
            <Table<RedrawCastCharacter>
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={cast.characters}
                columns={[
                    {
                        title: "设定图",
                        width: 110,
                        render: (_, item) => {
                            const asset = castAssets.get(item.id);
                            if (asset?.imageResourceId) return <img className="fastai-redraw-thumb" src={resourceFileUrl(asset.imageResourceId)} alt={`${item.name} 设定图`} loading="lazy" />;
                            if (asset?.design?.imageState === "failed")
                                return (
                                    <Tag color="error" title={asset.design.imageError}>
                                        出图失败
                                    </Tag>
                                );
                            return <span className="fastai-redraw-muted">-</span>;
                        },
                    },
                    { title: "角色", dataIndex: "name", width: 120, render: (name: string, item) => `${name}（${TIER_LABEL[item.tier] ?? item.tier}）` },
                    { title: "原片角色", dataIndex: "sources", width: 140, render: (sources: string[]) => sources.map((key) => originalName.get(key) ?? key).join("、") || "新角色" },
                    { title: "身份", dataIndex: "role", width: 160 },
                    { title: "外观", dataIndex: "appearance" },
                    { title: "服装", dataIndex: "outfit" },
                    {
                        title: "",
                        width: 150,
                        render: (_, item) => {
                            const asset = castAssets.get(item.id);
                            if (!asset) return null;
                            return (
                                <div className="fastai-redraw-row">
                                    {asset.design?.costume ? (
                                        <Button type="link" size="small" disabled={busy} onClick={() => setCostume({ asset, profile: structuredClone(asset.design!.costume!) })}>
                                            定妆
                                        </Button>
                                    ) : null}
                                    <Button type="link" size="small" disabled={busy} onClick={() => void act(() => regenerateRedrawAssetImage(project.id, asset.id, ""), "已安排重出设定图")}>
                                        重出图
                                    </Button>
                                </div>
                            );
                        },
                    },
                ]}
            />
            <SceneDesigns project={project} busy={busy} act={act} />
            {issues.length ? (
                <div>
                    <h3 className="fastai-redraw-subtitle">剧本检查（{issues.length}）</h3>
                    <ul className="fastai-redraw-issues">
                        {issues.map((issue, index) => (
                            <li key={index} data-level={issue.level}>
                                {issue.level === "major" ? <Tag color="error">重大</Tag> : <span className="fastai-redraw-tag">一般</span>}
                                <span>
                                    {issue.shot_ids.join("、")}：{issue.problem}
                                    {issue.suggestion ? `。建议：${issue.suggestion}` : ""}
                                </span>
                                {issue.applied ? <Tag color="success">已自动修改 {issue.applied} 处</Tag> : null}
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}
            <AppModal
                open={!!editing}
                title="修改人物表"
                width={960}
                okText="保存"
                cancelText="取消"
                onCancel={() => setEditing(null)}
                onOk={async () => editing && (await act(() => saveRedrawCast(project.id, editing), "已保存，定妆和剧本会重做")) && setEditing(null)}
            >
                {editing ? <CastEditor value={editing} onChange={setEditing} originals={project.assets.filter((asset) => asset.type === "character" && !asset.key.startsWith("cast."))} /> : null}
            </AppModal>
            <AppModal
                open={!!costume}
                title={`定妆：${costume?.asset.name ?? ""}`}
                width={720}
                okText="保存"
                cancelText="取消"
                onCancel={() => setCostume(null)}
                onOk={async () => costume && (await act(() => saveRedrawCostume(project.id, costume.asset.id, costume.profile), "已保存，设定图会重出")) && setCostume(null)}
            >
                {costume ? <CostumeEditor value={costume.profile} onChange={(profile) => setCostume({ ...costume, profile })} /> : null}
            </AppModal>
        </div>
    );
}

function SceneDesigns({ project, busy, act }: PanelProps) {
    const items = project.assets.filter((asset) => asset.type !== "character" && (asset.imageResourceId || asset.design?.imageState));
    if (!items.length) return null;
    return (
        <div>
            <h3 className="fastai-redraw-subtitle">场景与道具设定图</h3>
            <div className="fastai-redraw-gallery">
                {items.map((asset) => (
                    <figure key={asset.id} data-redraw-asset={asset.name}>
                        {asset.imageResourceId ? (
                            <img src={resourceFileUrl(asset.imageResourceId)} alt={asset.name} loading="lazy" />
                        ) : (
                            <Tag color="error" title={asset.design?.imageError}>
                                出图失败
                            </Tag>
                        )}
                        <figcaption>
                            {asset.name}
                            <Button type="link" size="small" disabled={busy} onClick={() => void act(() => regenerateRedrawAssetImage(project.id, asset.id, ""), "已安排重出")}>
                                重出
                            </Button>
                        </figcaption>
                    </figure>
                ))}
            </div>
        </div>
    );
}

function CastEditor({ value, onChange, originals }: { value: RedrawCastTable; onChange: (next: RedrawCastTable) => void; originals: RedrawAsset[] }) {
    const update = (index: number, patch: Partial<RedrawCastCharacter>) => onChange({ ...value, characters: value.characters.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
    return (
        <div className="fastai-redraw-form">
            <label>
                <span>新梗概</span>
                <Input.TextArea rows={2} value={value.synopsis} onChange={(event) => onChange({ ...value, synopsis: event.target.value })} />
            </label>
            {value.characters.map((item, index) => (
                <div key={item.id} className="fastai-redraw-grid fastai-redraw-boxed">
                    <label>
                        <span>{item.id} 名字</span>
                        <Input value={item.name} onChange={(event) => update(index, { name: event.target.value })} />
                    </label>
                    <label>
                        <span>主次</span>
                        <Select value={item.tier} onChange={(tier) => update(index, { tier })} options={Object.entries(TIER_LABEL).map(([key, label]) => ({ value: key, label }))} />
                    </label>
                    <label>
                        <span>对应原片角色</span>
                        <Select mode="multiple" value={item.sources} onChange={(sources) => update(index, { sources })} options={originals.map((asset) => ({ value: asset.key, label: asset.name }))} />
                    </label>
                    <label>
                        <span>身份</span>
                        <Input value={item.role} onChange={(event) => update(index, { role: event.target.value })} />
                    </label>
                    <label>
                        <span>外观</span>
                        <Input.TextArea rows={2} value={item.appearance} onChange={(event) => update(index, { appearance: event.target.value })} />
                    </label>
                    <label>
                        <span>服装</span>
                        <Input.TextArea rows={2} value={item.outfit} onChange={(event) => update(index, { outfit: event.target.value })} />
                    </label>
                </div>
            ))}
        </div>
    );
}

function CostumeEditor({ value, onChange }: { value: RedrawCostumeProfile; onChange: (next: RedrawCostumeProfile) => void }) {
    return (
        <div className="fastai-redraw-form">
            <label>
                <span>外貌</span>
                <Input.TextArea rows={3} value={value.look} onChange={(event) => onChange({ ...value, look: event.target.value })} />
            </label>
            <label>
                <span>正面服装</span>
                <Input.TextArea rows={2} value={value.outfit.front} onChange={(event) => onChange({ ...value, outfit: { ...value.outfit, front: event.target.value } })} />
            </label>
            <label>
                <span>背面服装</span>
                <Input.TextArea rows={2} value={value.outfit.back} onChange={(event) => onChange({ ...value, outfit: { ...value.outfit, back: event.target.value } })} />
            </label>
            <label>
                <span>声音</span>
                <Input.TextArea rows={2} value={value.voice.profile} onChange={(event) => onChange({ ...value, voice: { ...value.voice, profile: event.target.value } })} />
            </label>
        </div>
    );
}

// ---------- 镜头：剧本、分镜、视频与复核 ----------

function speakerOptions(project: RedrawProject) {
    const cast = project.creative?.cast?.characters ?? [];
    return [...cast.map((item) => ({ value: item.id, label: item.name })), { value: "narrator", label: "旁白" }];
}

function speakerName(project: RedrawProject, id: string) {
    if (id === "narrator") return "旁白";
    if (id.startsWith("voice:")) return id.slice(6);
    return project.creative?.cast?.characters.find((item) => item.id === id)?.name ?? id;
}

const VIDEO_STATE: Record<string, { label: string; color?: string }> = {
    "": { label: "待出片" },
    checking: { label: "复核中", color: "processing" },
    done: { label: "完成", color: "success" },
    failed: { label: "失败", color: "error" },
};

export function LocalizedShotsPanel({ project, busy, act }: PanelProps) {
    const [scriptShot, setScriptShot] = useState<{ shot: RedrawShot; clip: RedrawScriptClip } | null>(null);
    const [boardShot, setBoardShot] = useState<{ shot: RedrawShot; text: string } | null>(null);
    const [redo, setRedo] = useState<{ shot: RedrawShot; note: string } | null>(null);
    const uploadRef = useRef<HTMLInputElement>(null);
    const [uploadShot, setUploadShot] = useState<RedrawShot | null>(null);
    const [feedback, setFeedback] = useState<{ shot: RedrawShot; problems: string[]; note: string; withClip: boolean } | null>(null);
    const problemOptions = useQuery({ queryKey: ["redraw-feedback-problems"], queryFn: ({ signal }) => listRedrawFeedbackProblems(signal), staleTime: Infinity, enabled: !!feedback });
    const withScript = project.shots.filter((shot) => shot.script);
    if (!withScript.length) return <p className="fastai-redraw-muted">人物表完成后逐批生成二创剧本。</p>;
    return (
        <div className="fastai-redraw-shots">
            <input
                ref={uploadRef}
                type="file"
                accept="video/*"
                hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file || !uploadShot) return;
                    void act(async () => {
                        const resource = await uploadResourceFile(file, "video", { fileName: file.name });
                        return uploadRedrawShotVideo(project.id, uploadShot.id, resource.id);
                    }, "已替换，复核后重新导出成片");
                }}
            />
            <div className="fastai-redraw-row">
                <EraseAllSubtitlesButton project={project} busy={busy} act={act} />
            </div>
            {withScript.map((shot) => {
                const check = shot.lineCheck;
                const state = VIDEO_STATE[shot.videoState] ?? VIDEO_STATE[""];
                return (
                    <article key={shot.id} className="fastai-redraw-shot" data-redraw-shot={shot.idx + 1}>
                        <header className="fastai-redraw-row">
                            <strong>镜头 {shot.idx + 1}</strong>
                            <span className="fastai-redraw-muted">
                                原片 {formatRedrawDuration(shot.sourceEndMs - shot.sourceStartMs)}
                                {shot.videoSeconds ? ` · 视频 ${shot.videoSeconds} 秒` : ""}
                                {shot.script?.scene ? ` · ${shot.script.scene}` : ""}
                            </span>
                            {shot.storyboard ? state.color ? <Tag color={state.color}>{state.label}</Tag> : <span className="fastai-redraw-tag">{state.label}</span> : null}
                            {check ? <Tag color={check.pass ? "success" : "warning"}>{check.pass ? "台词复核通过" : "台词复核没过"}</Tag> : null}
                            <span className="fastai-redraw-spacer" />
                            <Button size="small" disabled={busy} onClick={() => setScriptShot({ shot, clip: structuredClone(shot.script!) })}>
                                改剧本
                            </Button>
                            <Button size="small" disabled={busy || !shot.storyboard} onClick={() => setBoardShot({ shot, text: JSON.stringify(shot.storyboard, null, 2) })}>
                                改分镜
                            </Button>
                            <Button size="small" disabled={busy || !shot.storyboard} onClick={() => setRedo({ shot, note: shot.videoNote })}>
                                重做视频
                            </Button>
                            <Button
                                size="small"
                                disabled={busy}
                                onClick={() => {
                                    setUploadShot(shot);
                                    uploadRef.current?.click();
                                }}
                            >
                                上传替换
                            </Button>
                            <EraseSubtitleButtons project={project} shot={shot} busy={busy} act={act} />
                            <Button size="small" onClick={() => setFeedback({ shot, problems: [], note: "", withClip: false })}>
                                反馈问题
                            </Button>
                        </header>
                        <div className="fastai-redraw-shot-body">
                            {shot.videoResourceId ? <video src={resourceFileUrl(shot.videoResourceId)} controls preload="none" /> : shot.clipResourceId ? <video src={resourceFileUrl(shot.clipResourceId)} controls preload="none" title="原片" /> : null}
                            <div className="fastai-redraw-shot-text">
                                <ol className="fastai-redraw-script">
                                    {shot.script!.lines.map((line) => {
                                        const missing = check?.missing?.includes(line.no) || check?.typos?.includes(line.no);
                                        return (
                                            <li key={line.no} data-bad={missing ? "true" : undefined}>
                                                <b>{speakerName(project, line.speaker)}</b>：{line.text}
                                            </li>
                                        );
                                    })}
                                </ol>
                                {check?.problems?.length ? <p className="fastai-redraw-error">{check.problems.join("；")}</p> : null}
                                {shot.videoError ? <p className="fastai-redraw-error">{shot.videoError}</p> : null}
                                {shot.videoRefs?.length ? <p className="fastai-redraw-muted">参考图：{shot.videoRefs.map((ref) => `${ref.label} ${ref.name}`).join("、")}</p> : null}
                                {shot.videoPrompt ? (
                                    <details>
                                        <summary className="fastai-redraw-muted">视频提示词</summary>
                                        <pre className="fastai-redraw-pre">{shot.videoPrompt}</pre>
                                    </details>
                                ) : null}
                            </div>
                        </div>
                    </article>
                );
            })}
            <AppModal
                open={!!scriptShot}
                title={`镜头 ${(scriptShot?.shot.idx ?? 0) + 1} 剧本`}
                width={820}
                okText="保存"
                cancelText="取消"
                onCancel={() => setScriptShot(null)}
                onOk={async () => scriptShot && (await act(() => saveRedrawShotScript(project.id, scriptShot.shot.id, scriptShot.clip), "已保存，这个镜头的分镜和视频会重做")) && setScriptShot(null)}
            >
                {scriptShot ? <ScriptEditor clip={scriptShot.clip} speakers={speakerOptions(project)} onChange={(clip) => setScriptShot({ ...scriptShot, clip })} /> : null}
            </AppModal>
            <AppModal
                open={!!boardShot}
                title={`镜头 ${(boardShot?.shot.idx ?? 0) + 1} 分镜`}
                width={820}
                okText="保存"
                cancelText="取消"
                onCancel={() => setBoardShot(null)}
                onOk={async () => {
                    if (!boardShot) return;
                    let parsed;
                    try {
                        parsed = JSON.parse(boardShot.text);
                    } catch {
                        return void act(() => Promise.reject(new Error("分镜不是合法的 JSON")));
                    }
                    if (await act(() => saveRedrawShotStoryboard(project.id, boardShot.shot.id, parsed), "已保存，这个镜头的视频会重做")) setBoardShot(null);
                }}
            >
                {boardShot ? <Input.TextArea rows={22} className="fastai-redraw-code" value={boardShot.text} onChange={(event) => setBoardShot({ ...boardShot, text: event.target.value })} /> : null}
            </AppModal>
            <AppModal
                open={!!redo}
                title={`重做镜头 ${(redo?.shot.idx ?? 0) + 1} 的视频`}
                okText="重做"
                cancelText="取消"
                onCancel={() => setRedo(null)}
                onOk={async () => redo && (await act(() => redoRedrawShotVideo(project.id, redo.shot.id, redo.note), "已安排重做")) && setRedo(null)}
            >
                <label className="fastai-redraw-form">
                    <span className="fastai-redraw-muted">哪里不满意（会追加到视频提示词，可不填）</span>
                    <Input.TextArea rows={3} maxLength={300} value={redo?.note} onChange={(event) => redo && setRedo({ ...redo, note: event.target.value })} />
                </label>
            </AppModal>
            <AppModal
                open={!!feedback}
                title={`反馈镜头 ${(feedback?.shot.idx ?? 0) + 1} 的问题`}
                okText="提交反馈"
                cancelText="取消"
                okButtonProps={{ disabled: !feedback || (!feedback.problems.length && !feedback.note.trim()) }}
                onCancel={() => setFeedback(null)}
                onOk={async () =>
                    feedback && (await act(() => submitRedrawFeedback(project.id, [{ shotId: feedback.shot.id, problems: feedback.problems, note: feedback.note, withClip: feedback.withClip }]), "已提交，管理员会根据诊断包排查")) && setFeedback(null)
                }
            >
                <div className="fastai-redraw-form">
                    <span className="fastai-redraw-muted">勾选问题类型，或写一句不满意的地方（至少一项）。</span>
                    <Checkbox.Group options={problemOptions.data ?? []} value={feedback?.problems} onChange={(value) => feedback && setFeedback({ ...feedback, problems: value as string[] })} />
                    <Input.TextArea rows={3} maxLength={300} placeholder="例如：第二句台词没说出来" value={feedback?.note} onChange={(event) => feedback && setFeedback({ ...feedback, note: event.target.value })} />
                    <Checkbox checked={feedback?.withClip} onChange={(event) => feedback && setFeedback({ ...feedback, withClip: event.target.checked })}>
                        附上原片片段
                    </Checkbox>
                </div>
            </AppModal>
        </div>
    );
}

function ScriptEditor({ clip, speakers, onChange }: { clip: RedrawScriptClip; speakers: { value: string; label: string }[]; onChange: (next: RedrawScriptClip) => void }) {
    const setLine = (index: number, patch: Partial<RedrawScriptLine>) => onChange({ ...clip, lines: clip.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)) });
    return (
        <div className="fastai-redraw-form">
            <div className="fastai-redraw-grid">
                <label>
                    <span>场景</span>
                    <Input value={clip.scene} onChange={(event) => onChange({ ...clip, scene: event.target.value })} />
                </label>
                <label>
                    <span>环境</span>
                    <Input value={clip.setting} onChange={(event) => onChange({ ...clip, setting: event.target.value })} />
                </label>
            </div>
            {clip.lines.map((line, index) => (
                <div key={`${line.no}-${index}`} className="fastai-redraw-row">
                    <Select style={{ width: 140 }} value={line.speaker} onChange={(speaker) => setLine(index, { speaker })} options={speakers} />
                    <Input style={{ flex: 1 }} value={line.text} onChange={(event) => setLine(index, { text: event.target.value })} />
                    <Button type="text" danger onClick={() => onChange({ ...clip, lines: clip.lines.filter((_, i) => i !== index) })}>
                        删除
                    </Button>
                </div>
            ))}
            <Button onClick={() => onChange({ ...clip, lines: [...clip.lines, { no: "", speaker: speakers[0]?.value ?? "narrator", text: "" }] })}>+ 加一句</Button>
        </div>
    );
}

// ---------- 成片与字幕 ----------

export function FinalPanel({ project }: { project: RedrawProject }) {
    const { message } = App.useApp();
    const exported = project.creative?.export;
    const subs = project.creative?.subtitles;
    if (!project.finalResourceId) return <p className="fastai-redraw-muted">所有镜头完成后自动拼接成片。</p>;
    const download = async (kind: "final" | "translated") => {
        try {
            const srt = await getRedrawSRT(project.id, kind);
            downloadText(srt.name, srt.text);
        } catch (error) {
            message.error(errorText(error));
        }
    };
    return (
        <div className="fastai-redraw-form">
            <video className="fastai-redraw-final" src={resourceFileUrl(project.finalResourceId)} controls preload="metadata" />
            {exported ? (
                <p className="fastai-redraw-muted">
                    成片 {formatRedrawDuration(exported.durationMs)}，原片 {formatRedrawDuration(exported.sourceDurationMs)}，{exported.width}×{exported.height}
                </p>
            ) : null}
            <div className="fastai-redraw-row">
                <Button href={resourceFileUrl(project.finalResourceId)} download>
                    下载成片
                </Button>
                <Button disabled={!subs} onClick={() => void download("final")}>
                    下载字幕
                </Button>
                {subs?.translated ? <Button onClick={() => void download("translated")}>下载译文字幕</Button> : null}
            </div>
            <VoiceCheckCard projectId={project.id} version={project.finalResourceId} />
        </div>
    );
}

const shotList = (shots: number[]) => shots.map((idx) => idx + 1).join("、");

/** 整集声音检查：按角色汇总逐镜头台词复核，标出要人看的角色和镜头。 */
function VoiceCheckCard({ projectId, version }: { projectId: string; version: string }) {
    const check = useQuery({ queryKey: ["redraw-voice-check", projectId, version], queryFn: ({ signal }) => getRedrawVoiceCheck(projectId, signal) });
    const data = check.data;
    if (check.isError) return <p className="fastai-redraw-muted">{errorText(check.error)}</p>;
    if (!data) return null;
    return (
        <section className="fastai-redraw-voice-check">
            <h3>整集声音检查</h3>
            <p className="fastai-redraw-muted">
                复核了 {data.checkedShots}/{data.shots} 个镜头
                {data.failedShots.length ? `，没过：镜头 ${shotList(data.failedShots)}` : ""}
                {data.silentShots?.length ? `，没有声音：镜头 ${shotList(data.silentShots)}` : ""}
                {data.overrunShots?.length ? `，台词超时：镜头 ${shotList(data.overrunShots)}` : ""}。{data.voiceprintNote}。
            </p>
            <ul>
                {data.characters.map((c) => (
                    <li key={c.id} data-bad={c.flagged ? "true" : undefined}>
                        <strong>{c.name}</strong>
                        <span className="fastai-redraw-muted">
                            {" "}
                            {c.lines} 句 · 镜头 {shotList(c.shots)}
                            {c.wrongSpeaker?.length ? ` · 说错人 ${c.wrongSpeaker.join("、")}` : ""}
                            {c.missing?.length ? ` · 漏说 ${c.missing.join("、")}` : ""}
                            {c.typos?.length ? ` · 错字 ${c.typos.join("、")}` : ""}
                            {c.reasons?.length ? ` · ${c.reasons.join("；")}` : ""}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

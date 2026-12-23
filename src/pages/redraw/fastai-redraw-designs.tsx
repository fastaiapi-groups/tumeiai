// fastai: 角色、场景、道具的设定图：一键准备全部素材、历史图挑选（可指定镜头）、沿用原片长相、多套造型。
import { useQuery } from "@tanstack/react-query";
import { App, Button, Checkbox, Input, Select, Tag } from "antd";
import { useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { regenerateRedrawAssetImage, type RedrawAsset, type RedrawAssetType } from "@/services/api/redraw-fastai";
import { generateRedrawOutfit, getRedrawPreparePlan, pickRedrawAssetImage, planRedrawOutfits, prepareRedrawAssets, saveRedrawOutfits, setRedrawKeepLook, type RedrawOutfitInput } from "@/services/api/redraw-studio-fastai";
import { resourceFileUrl } from "@/services/api/resources";

import { redrawErrorText, redrawShotNumbers, type RedrawPanelProps } from "./fastai-redraw-shared";

const TYPE_LABEL: Record<RedrawAssetType, string> = { character: "角色", scene: "场景", prop: "道具" };
const KIND_LABEL = { design: "设定图", outfit: "造型图", voice: "试读音" };
const yuan = (micro: number) => (micro / 1e6).toFixed(2);

export function DesignsPanel({ project, busy, act }: RedrawPanelProps) {
    const [prepareOpen, setPrepareOpen] = useState(false);
    const [history, setHistory] = useState<string | null>(null);
    const [outfits, setOutfits] = useState<string | null>(null);
    const [redo, setRedo] = useState<{ asset: RedrawAsset; prompt: string } | null>(null);
    const localized = project.mode === "localized";
    const castReady = !!project.creative?.cast;
    // 画风转绘的角色看二创角色；场景、道具两种模式相同。
    const assets = project.assets.filter((asset) => (asset.type === "character" && localized ? asset.key.startsWith("cast.") : !asset.key.startsWith("cast.")));
    const preparing = project.actions?.find((step) => step.name === "prepare_assets");
    if (localized && !castReady) return <p className="fastai-redraw-muted">确认台词、生成人物表后，这里出角色、场景和道具的设定图。</p>;
    if (project.settings.gridStyle && !project.settings.gridStyleDesigns) return <p className="fastai-redraw-muted">这个项目没有勾选出设定图，直接按宫格换画风。如果同一个人在不同镜头里长得不一样，可以在「画风设置」里打开「出设定图锁定长相」。</p>;
    return (
        <div className="fastai-redraw-panel">
            {localized ? (
                <div className="fastai-redraw-row">
                    <Button type="primary" disabled={busy} onClick={() => setPrepareOpen(true)}>
                        一键准备全部素材
                    </Button>
                    {preparing?.status === "running" || preparing?.status === "pending" ? <Tag color="processing">准备中</Tag> : null}
                    {preparing?.detail ? <span className="fastai-redraw-muted">{preparing.detail}</span> : <span className="fastai-redraw-muted">先列清单和预计费用，确认后才出图</span>}
                    {preparing?.error ? <span className="fastai-redraw-error">{preparing.error}</span> : null}
                </div>
            ) : null}
            {(["character", "scene", "prop"] as RedrawAssetType[]).map((type) => {
                const items = assets.filter((asset) => asset.type === type);
                if (!items.length) return null;
                return (
                    <section key={type}>
                        <h3 className="fastai-redraw-subhead">
                            {TYPE_LABEL[type]}（{items.length}）
                        </h3>
                        <div className="fastai-redraw-designs">
                            {items.map((asset) => {
                                const cast = asset.key.startsWith("cast.") ? project.creative?.cast?.characters.find((item) => `cast.${item.id}` === asset.key) : undefined;
                                const sets = asset.design?.outfits ?? [];
                                const past = asset.design?.history ?? [];
                                return (
                                    <article key={asset.id} className="fastai-redraw-asset" data-redraw-design={asset.name}>
                                        {asset.imageResourceId ? (
                                            <a href={resourceFileUrl(asset.imageResourceId)} target="_blank" rel="noreferrer">
                                                <img src={resourceFileUrl(asset.imageResourceId)} alt={`${asset.name} 设定图`} loading="lazy" />
                                            </a>
                                        ) : (
                                            <div className="fastai-redraw-placeholder">{asset.design?.imageState === "failed" ? "出图失败" : "还没有设定图"}</div>
                                        )}
                                        <header>
                                            <strong>{asset.name}</strong>
                                            {sets.length ? <span className="fastai-redraw-tag">{sets.length} 套造型</span> : null}
                                            {past.length ? <span className="fastai-redraw-tag">历史 {past.length} 张</span> : null}
                                        </header>
                                        {asset.design?.imageError ? <p className="fastai-redraw-error">{asset.design.imageError}</p> : null}
                                        {cast ? (
                                            <Checkbox
                                                checked={!!cast.keep_look}
                                                disabled={busy}
                                                onChange={(event) => void act(() => setRedrawKeepLook(project.id, asset.id, event.target.checked), event.target.checked ? "已改成原片长相，设定图会重出" : "已改回二创长相，设定图会重出，点「继续」开始")}
                                            >
                                                沿用原片长相
                                            </Checkbox>
                                        ) : null}
                                        <footer>
                                            {localized || asset.imageResourceId || asset.design?.imageState ? (
                                                <Button size="small" type="link" disabled={busy} onClick={() => setRedo({ asset, prompt: asset.design?.prompt?.prompt ?? "" })}>
                                                    {asset.imageResourceId ? "重出" : "出图"}
                                                </Button>
                                            ) : null}
                                            <Button size="small" type="link" disabled={!past.length} onClick={() => setHistory(asset.id)}>
                                                历史图
                                            </Button>
                                            {cast ? (
                                                <Button size="small" type="link" onClick={() => setOutfits(asset.id)}>
                                                    造型
                                                </Button>
                                            ) : null}
                                        </footer>
                                    </article>
                                );
                            })}
                        </div>
                    </section>
                );
            })}
            {prepareOpen ? <PrepareModal project={project} busy={busy} act={act} onClose={() => setPrepareOpen(false)} /> : null}
            <AppModal
                open={!!redo}
                title={`重出「${redo?.asset.name ?? ""}」的设定图`}
                width={680}
                okText="出图"
                cancelText="取消"
                onCancel={() => setRedo(null)}
                onOk={async () => {
                    if (!redo) return;
                    const old = redo.asset.design?.prompt?.prompt ?? "";
                    if (await act(() => regenerateRedrawAssetImage(project.id, redo.asset.id, redo.prompt.trim() === old.trim() ? "" : redo.prompt.trim()), "已安排出图，点「继续」开始；旧图留在历史图里")) setRedo(null);
                }}
            >
                {redo ? (
                    <div className="fastai-redraw-form">
                        <label>
                            <span>出图提示词（不改就让 AI 重新写一遍再出）</span>
                            <Input.TextArea rows={8} maxLength={1500} value={redo.prompt} onChange={(event) => setRedo({ ...redo, prompt: event.target.value })} />
                        </label>
                    </div>
                ) : null}
            </AppModal>
            {history ? <HistoryModal assetId={history} project={project} busy={busy} act={act} onClose={() => setHistory(null)} /> : null}
            {outfits ? <OutfitsModal assetId={outfits} project={project} busy={busy} act={act} onClose={() => setOutfits(null)} /> : null}
        </div>
    );
}

function PrepareModal({ project, busy, act, onClose }: RedrawPanelProps & { onClose: () => void }) {
    const [withOutfits, setWithOutfits] = useState(true);
    const [withVoices, setWithVoices] = useState(false);
    const plan = useQuery({ queryKey: ["redraw-fastai", "prepare", project.id], queryFn: ({ signal }) => getRedrawPreparePlan(project.id, signal), gcTime: 0 });
    const data = plan.data;
    const items = (data?.items ?? []).filter((item) => item.kind === "design" || (item.kind === "outfit" ? withOutfits : withVoices));
    const images = items.filter((item) => item.kind !== "voice").length;
    const voices = items.length - images;
    const unknown = data && ((images && !data.imageUnitMicrocredits) || (voices && !data.voiceUnitMicrocredits));
    const cost = data ? images * data.imageUnitMicrocredits + voices * data.voiceUnitMicrocredits : 0;
    return (
        <AppModal
            open
            title="一键准备全部素材"
            okText={`开始准备 ${items.length} 项`}
            cancelText="取消"
            okButtonProps={{ disabled: busy || !items.length || !!data?.blockedReason }}
            onCancel={onClose}
            onOk={async () => (await act(() => prepareRedrawAssets(project.id, { outfits: withOutfits, voices: withVoices }), "已开始准备素材")) && onClose()}
        >
            <div className="fastai-redraw-form">
                {plan.isError ? <p className="fastai-redraw-error">{redrawErrorText(plan.error)}</p> : null}
                {plan.isLoading ? <p className="fastai-redraw-muted">正在列清单…</p> : null}
                {data?.blockedReason ? <p className="fastai-redraw-error">{data.blockedReason}</p> : null}
                <div className="fastai-redraw-row">
                    <Checkbox checked={withOutfits} onChange={(event) => setWithOutfits(event.target.checked)}>
                        角色的其他造型图
                    </Checkbox>
                    <Checkbox checked={withVoices} onChange={(event) => setWithVoices(event.target.checked)}>
                        角色试读音
                    </Checkbox>
                </div>
                {data && !data.blockedReason ? (
                    <>
                        <p>
                            共 {images} 张图{voices ? `、${voices} 段声音` : ""}，{unknown ? "还没有扣费记录，暂时估不出费用" : `预计约 ${yuan(cost)} 元（按最近一次实际扣费估算，最终以实际扣费为准）`}
                        </p>
                        {items.length ? (
                            <ul className="fastai-redraw-plan">
                                {items.map((item, index) => (
                                    <li key={index}>
                                        <span className="fastai-redraw-tag">{KIND_LABEL[item.kind]}</span> {item.name}
                                        {item.detail ? <span className="fastai-redraw-muted"> {item.detail}</span> : null}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="fastai-redraw-muted">素材都齐了，没有要准备的。</p>
                        )}
                    </>
                ) : null}
            </div>
        </AppModal>
    );
}

function HistoryModal({ assetId, project, busy, act, onClose }: RedrawPanelProps & { assetId: string; onClose: () => void }) {
    const [shotIds, setShotIds] = useState<string[]>([]);
    const asset = project.assets.find((item) => item.id === assetId);
    if (!asset) return null;
    const images = [...(asset.imageResourceId ? [{ resourceId: asset.imageResourceId, at: "", main: true }] : []), ...(asset.design?.history ?? []).filter((item) => item.resourceId !== asset.imageResourceId).map((item) => ({ ...item, main: false }))];
    const pinned = project.shots.filter((shot) => shot.studio?.refImages?.[asset.key]);
    return (
        <AppModal open title={`「${asset.name}」用哪张图`} width={820} footer={null} onCancel={onClose}>
            <div className="fastai-redraw-form">
                <label>
                    <span>只用在这些镜头（不选就换成主图，全片都用）</span>
                    <Select mode="multiple" allowClear value={shotIds} onChange={setShotIds} options={project.shots.map((shot) => ({ value: shot.id, label: `镜头 ${shot.idx + 1}` }))} />
                </label>
                {pinned.length ? (
                    <div className="fastai-redraw-row">
                        <span className="fastai-redraw-muted">单独指定过图的镜头：{redrawShotNumbers(pinned.map((shot) => shot.idx))}</span>
                        <Button
                            size="small"
                            disabled={busy}
                            onClick={() =>
                                void act(
                                    () =>
                                        pickRedrawAssetImage(
                                            project.id,
                                            asset.id,
                                            "",
                                            pinned.map((shot) => shot.id),
                                        ),
                                    "这些镜头恢复用主图",
                                )
                            }
                        >
                            全部恢复用主图
                        </Button>
                    </div>
                ) : null}
                <div className="fastai-redraw-gallery">
                    {images.map((image) => (
                        <figure key={image.resourceId}>
                            <img src={resourceFileUrl(image.resourceId)} alt={`${asset.name} ${image.main ? "主图" : "历史图"}`} loading="lazy" />
                            <figcaption>
                                {image.main ? "主图" : new Date(image.at).toLocaleString("zh-CN")}{" "}
                                <Button
                                    size="small"
                                    type="link"
                                    disabled={busy || (image.main && !shotIds.length)}
                                    onClick={() => void act(() => pickRedrawAssetImage(project.id, asset.id, image.resourceId, shotIds), shotIds.length ? "已指定，这些镜头要重做视频" : "已换成主图，用到它的镜头要重做视频")}
                                >
                                    {shotIds.length ? "用在选中镜头" : "设为主图"}
                                </Button>
                            </figcaption>
                        </figure>
                    ))}
                </div>
            </div>
        </AppModal>
    );
}

function OutfitsModal({ assetId, project, busy, act, onClose }: RedrawPanelProps & { assetId: string; onClose: () => void }) {
    const { message } = App.useApp();
    const asset = project.assets.find((item) => item.id === assetId);
    const saved = asset?.design?.outfits ?? [];
    const [draft, setDraft] = useState<RedrawOutfitInput[] | null>(null);
    if (!asset) return null;
    const rows = draft ?? saved.map(({ id, name, description, shots }) => ({ id, name, description, shots }));
    const update = (index: number, patch: Partial<RedrawOutfitInput>) => setDraft(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    const save = async () => {
        if (rows.some((row) => !row.description.trim())) return void message.warning("每套造型都要写明穿什么");
        if (await act(() => saveRedrawOutfits(project.id, asset.id, rows), "造型已保存")) setDraft(null);
    };
    return (
        <AppModal open title={`「${asset.name}」的造型`} width={820} okText="保存造型" cancelText="关闭" okButtonProps={{ disabled: busy || !draft }} onCancel={onClose} onOk={() => void save()}>
            <div className="fastai-redraw-form">
                <div className="fastai-redraw-row">
                    <Button disabled={busy || !!draft} onClick={() => void act(() => planRedrawOutfits(project.id, asset.id), "已按剧本归类")}>
                        按剧本自动归类
                    </Button>
                    <Button disabled={busy} onClick={() => setDraft([...rows, { id: "", name: `造型 ${rows.length + 1}`, description: "", shots: [] }])}>
                        加一套
                    </Button>
                    <span className="fastai-redraw-muted">没分到造型的镜头用主设定图。归类不扣费，出图才扣费。</span>
                </div>
                {rows.length ? null : <p className="fastai-redraw-muted">还没有造型，全片都用主设定图。</p>}
                {rows.map((row, index) => {
                    const image = saved.find((item) => item.id === row.id)?.image;
                    const changed = saved.find((item) => item.id === row.id)?.description !== row.description;
                    return (
                        <div key={row.id || `new-${index}`} className="fastai-redraw-boxed fastai-redraw-outfit">
                            {image?.resourceId && !changed ? (
                                <img src={resourceFileUrl(image.resourceId)} alt={`${asset.name} ${row.name}`} loading="lazy" />
                            ) : (
                                <div className="fastai-redraw-placeholder">{image?.state === "running" ? "出图中" : "还没有图"}</div>
                            )}
                            <div className="fastai-redraw-form">
                                <Input aria-label="造型名" maxLength={40} value={row.name} disabled={busy} onChange={(event) => update(index, { name: event.target.value })} />
                                <Input.TextArea
                                    aria-label="穿什么"
                                    rows={2}
                                    maxLength={300}
                                    placeholder="穿什么，比如：黑色西装，白衬衫，不打领带"
                                    value={row.description}
                                    disabled={busy}
                                    onChange={(event) => update(index, { description: event.target.value })}
                                />
                                <Select
                                    mode="multiple"
                                    aria-label="用在哪些镜头"
                                    placeholder="用在哪些镜头"
                                    disabled={busy}
                                    value={row.shots}
                                    onChange={(shots) => update(index, { shots })}
                                    options={project.shots.map((shot) => ({ value: shot.idx, label: `镜头 ${shot.idx + 1}`, disabled: rows.some((other, i) => i !== index && other.shots.includes(shot.idx)) }))}
                                />
                                {image?.state === "failed" ? <p className="fastai-redraw-error">{image.error || "出图失败"}</p> : null}
                                <div className="fastai-redraw-row">
                                    <Button
                                        size="small"
                                        disabled={busy || !!draft || !row.id || image?.state === "running"}
                                        title={draft ? "先保存造型" : undefined}
                                        onClick={() => void act(() => generateRedrawOutfit(project.id, asset.id, row.id), "已开始出造型图")}
                                    >
                                        {image?.resourceId ? "重出造型图" : "出造型图"}
                                    </Button>
                                    <Button size="small" type="link" danger disabled={busy} onClick={() => setDraft(rows.filter((_, i) => i !== index))}>
                                        删除
                                    </Button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </AppModal>
    );
}

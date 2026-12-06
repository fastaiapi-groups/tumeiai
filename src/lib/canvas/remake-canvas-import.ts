// tumeiai: 视频复刻「导入画布」——把一部剧的解析结果摆成一张新画布（纯函数，只排节点与连线）。
//
// 布局从左到右：故事 → 人物（含关系卡与连线）→ 场景 → 道具；下面每集一个分组（概要 + 分镜表）。
// - 人物 / 场景 / 道具是图片节点：有参考图的直接带图，没有的留空待生成；提示词是外貌或描述，可改后重新生成。
// - 关系卡是文本节点，两端人物各连一条线过去，画布上一眼能看出谁和谁是什么关系。
// - 分镜表每行绑定本镜出镜的人物、场景（assetBindings），在画布上逐镜生成图片或视频时自动带上这些参考图。
// 素材登记、写入画布由调用方完成。

import { nanoid } from "nanoid";

import { FRAME_HEADER_HEIGHT, FRAME_PADDING } from "@/lib/canvas/canvas-frame";
import { createCanvasNode, createStoryboardRow } from "@/lib/canvas/canvas-project-domain";
import { CanvasNodeType, type CanvasConnection, type CanvasNodeData, type StoryboardAssetBinding, type StoryboardColumn } from "@/types/canvas";

export type RemakeCanvasImage = { resource_id: string; width?: number | null; height?: number | null };
export type RemakeCanvasEntity = { id: string; name: string; description: string; image?: RemakeCanvasImage | null };
export type RemakeCanvasCharacter = RemakeCanvasEntity & { role: string; appearance: string; voice: string };
export type RemakeCanvasRelationship = { a: string; b: string; a_name: string; b_name: string; type: string; description: string; latest: string; a_calls_b: string; b_calls_a: string; secret: boolean };
export type RemakeCanvasRow = {
    seconds: number;
    plot: string;
    dialogue: string;
    shot_size: string;
    camera: string;
    emotion: string;
    audio: string;
    transition: string;
    characters: string[];
    location?: string | null;
    start_ms?: number | null;
    end_ms?: number | null;
};
export type RemakeCanvasEpisode = { n: number; title: string; summary: string; cliffhanger: string; rows: RemakeCanvasRow[] };
export type RemakeCanvasExport = {
    title: string;
    aspect_ratio: string;
    story: { logline: string; synopsis: string; genres: string[]; setting: string; visual: string; secrets: string[]; threads: string[] };
    characters: RemakeCanvasCharacter[];
    relationships: RemakeCanvasRelationship[];
    locations: RemakeCanvasEntity[];
    props: RemakeCanvasEntity[];
    episodes: RemakeCanvasEpisode[];
    warnings: string[];
};
export type RemakeCanvasMedia = { assetIdOf: (resourceId: string) => string | undefined };

const GAP = 40;
const CARD = 260; // 人物 / 场景 / 道具图片节点的最长边
const TEXT_W = 380;
const REL_W = 260;
const REL_H = 150;
const SCRIPT_W = 1280;
const SCRIPT_ROW_H = 46;
const SCRIPT_COLUMNS: StoryboardColumn[] = ["shotNumber", "durationSeconds", "plotDescription", "dialogue", "shotSize", "camera", "emotion", "audioEffects", "assets"];

function sized(image: RemakeCanvasImage | null | undefined, fallbackRatio: [number, number]) {
    const [w, h] = image?.width && image?.height ? [image.width, image.height] : fallbackRatio;
    return w >= h ? { width: CARD, height: Math.round((CARD * h) / w) } : { width: Math.round((CARD * w) / h), height: CARD };
}

function textNode(title: string, content: string, x: number, y: number, width = TEXT_W, height = 260): CanvasNodeData {
    const node = createCanvasNode(CanvasNodeType.Text, { x: 0, y: 0 }, { content, status: "success", fontSize: 13 });
    return { ...node, title, position: { x, y }, width, height };
}

function imageNode(title: string, prompt: string, category: "character" | "environment" | "prop", image: RemakeCanvasImage | null | undefined, media: RemakeCanvasMedia, x: number, y: number, ratio: [number, number]): CanvasNodeData {
    const assetId = image ? media.assetIdOf(image.resource_id) : undefined;
    const withImage = image && assetId ? { content: `/api/resources/${image.resource_id}/file`, storageKey: `resource:${image.resource_id}`, assetId, status: "success" as const } : { status: "idle" as const };
    const node = createCanvasNode(CanvasNodeType.Image, { x: 0, y: 0 }, { ...withImage, prompt, composerContent: prompt, assetCategory: category, manualSize: true });
    return { ...node, title, position: { x, y }, ...sized(withImage.status === "success" ? image : null, ratio) };
}

function frame(title: string, workflowTitle: string, children: CanvasNodeData[]): CanvasNodeData[] {
    const left = Math.min(...children.map((n) => n.position.x)) - FRAME_PADDING;
    const top = Math.min(...children.map((n) => n.position.y)) - FRAME_PADDING - FRAME_HEADER_HEIGHT;
    const width = Math.max(...children.map((n) => n.position.x + n.width)) + FRAME_PADDING - left;
    const height = Math.max(...children.map((n) => n.position.y + n.height)) + FRAME_PADDING - top;
    const node = createCanvasNode(CanvasNodeType.Frame, { x: 0, y: 0 }, { workflowTitle, frame: { collapsed: false, expandedWidth: width, expandedHeight: height } });
    const framed = { ...node, title, position: { x: left, y: top }, width, height };
    return [framed, ...children.map((child) => ({ ...child, parentId: framed.id }))];
}

function edge(fromNodeId: string, toNodeId: string): CanvasConnection {
    return { id: `conn-${nanoid()}`, fromNodeId, toNodeId };
}

function lines(...parts: Array<string | false | null | undefined>) {
    return parts.filter((p): p is string => Boolean(p && p.trim())).join("\n");
}

function ratioOf(value: string): [number, number] {
    const [w, h] = value.split(":").map(Number);
    return w > 0 && h > 0 ? [w, h] : [9, 16];
}

/** 按列数排成网格。 */
function placeGrid<T>(items: T[], columns: number, cell: { width: number; height: number }, x0: number, y0: number, build: (item: T, x: number, y: number) => CanvasNodeData) {
    return items.map((item, index) => build(item, x0 + (index % columns) * (cell.width + GAP), y0 + Math.floor(index / columns) * (cell.height + GAP)));
}

function right(nodes: CanvasNodeData[]) {
    return Math.max(...nodes.map((n) => n.position.x + n.width));
}

function bottom(nodes: CanvasNodeData[]) {
    return Math.max(...nodes.map((n) => n.position.y + n.height));
}

export function buildRemakeCanvas(data: RemakeCanvasExport, media: RemakeCanvasMedia) {
    const nodes: CanvasNodeData[] = [];
    const connections: CanvasConnection[] = [];
    const ratio = ratioOf(data.aspect_ratio);
    const s = data.story;

    // 故事
    const storyNodes = [
        textNode("故事梗概", lines(s.logline && `一句话：${s.logline}`, s.synopsis, s.genres.length ? `题材：${s.genres.join("、")}` : ""), 0, 0, TEXT_W, 300),
        textNode("世界观与画风", lines(s.setting && `背景：${s.setting}`, s.visual && `画风：${s.visual}`), 0, 300 + GAP, TEXT_W, 220),
    ];
    if (s.secrets.length || s.threads.length) {
        storyNodes.push(textNode("秘密与伏笔", lines(...s.secrets.map((x) => `· ${x}`), ...s.threads.map((x) => `· ${x}`)), 0, 560 + GAP * 2, TEXT_W, 300));
    }
    const storyGroup = frame(`${data.title} · 故事`, "故事", storyNodes);
    nodes.push(...storyGroup);
    let x = right(storyGroup) + GAP * 3;
    const top = Math.min(...storyGroup.map((n) => n.position.y)) + FRAME_HEADER_HEIGHT + FRAME_PADDING;

    // 人物与关系
    const nodeOf = new Map<string, CanvasNodeData>();
    const columns = Math.max(3, Math.min(6, Math.ceil(Math.sqrt(data.characters.length * 2))));
    const people = placeGrid(data.characters, columns, { width: CARD, height: CARD }, x, top, (c, px, py) => {
        const prompt = lines(c.appearance, c.voice && `声线：${c.voice}`);
        const node = imageNode(`人物 · ${c.name}`, prompt || c.name, "character", c.image, media, px, py, ratio);
        nodeOf.set(c.id, node);
        return node;
    });
    const bios = people.map((p, index) => {
        const c = data.characters[index];
        return textNode(`${c.name} · 小传`, lines(c.role && `定位：${c.role}`, c.description), p.position.x, p.position.y + CARD + 12, CARD, 200);
    });
    // 小传紧贴在头像下面：按行把下一行人物往下挪出小传的高度
    for (let index = 0; index < people.length; index++) {
        const row = Math.floor(index / columns);
        const shift = row * (200 + 12);
        people[index] = { ...people[index], position: { ...people[index].position, y: people[index].position.y + shift } };
        bios[index] = { ...bios[index], position: { ...bios[index].position, y: bios[index].position.y + shift } };
        nodeOf.set(data.characters[index].id, people[index]);
    }
    const relTop = (people.length ? bottom([...people, ...bios]) : top) + GAP * 2;
    const relColumns = Math.max(columns, 3);
    const relations = placeGrid(data.relationships, relColumns, { width: REL_W, height: REL_H }, x, relTop, (r, px, py) =>
        textNode(
            `${r.a_name} ↔ ${r.b_name}`,
            lines(`${r.type}${r.secret ? "（隐藏关系）" : ""}`, r.latest && `后来：${r.latest}`, r.description, r.a_calls_b && `${r.a_name}称${r.b_name}：${r.a_calls_b}`, r.b_calls_a && `${r.b_name}称${r.a_name}：${r.b_calls_a}`),
            px,
            py,
            REL_W,
            REL_H,
        ),
    );
    data.relationships.forEach((r, index) => {
        const a = nodeOf.get(r.a);
        const b = nodeOf.get(r.b);
        if (a) connections.push(edge(a.id, relations[index].id));
        if (b) connections.push(edge(b.id, relations[index].id));
    });
    if (people.length) {
        const group = frame(`人物与关系（${data.characters.length} 人 · ${data.relationships.length} 条关系）`, "人物", [...people, ...bios, ...relations]);
        nodes.push(...group);
        x = right(group) + GAP * 3;
    }

    // 场景、道具
    for (const [label, category, items] of [
        ["场景", "environment", data.locations],
        ["道具", "prop", data.props],
    ] as const) {
        if (!items.length) continue;
        const cols = Math.min(3, items.length);
        const cards = placeGrid(items, cols, { width: CARD, height: CARD + 110 }, x, top, (item, px, py) => {
            const node = imageNode(`${label} · ${item.name}`, item.description || item.name, category, item.image, media, px, py, category === "environment" ? [ratio[1], ratio[0]] : [1, 1]);
            nodeOf.set(item.id, node);
            return node;
        });
        const notes = cards.map((card, index) => textNode(`${items[index].name} · 说明`, items[index].description || items[index].name, card.position.x, card.position.y + CARD + 10, CARD, 100));
        const group = frame(`${label}（${items.length}）`, label, [...cards, ...notes]);
        nodes.push(...group);
        x = right(group) + GAP * 3;
    }

    // 每集：概要 + 分镜表（每行绑定出镜人物与场景）
    let y = bottom(nodes) + GAP * 4;
    for (const ep of data.episodes) {
        const summary = textNode(`第 ${ep.n} 集 · 概要`, lines(ep.summary, ep.cliffhanger && `结尾悬念：${ep.cliffhanger}`), 0, y + FRAME_HEADER_HEIGHT + FRAME_PADDING, TEXT_W, 260);
        const rows = ep.rows.map((r, index) => {
            const bindings: StoryboardAssetBinding[] = [];
            for (const id of r.characters) {
                const node = nodeOf.get(id);
                if (node) bindings.push({ nodeId: node.id, role: "character", priority: bindings.length + 1 });
            }
            const place = r.location ? nodeOf.get(r.location) : undefined;
            if (place) bindings.push({ nodeId: place.id, role: "environment", priority: bindings.length + 1 });
            const names = r.characters.map((id) => data.characters.find((c) => c.id === id)).filter((c): c is RemakeCanvasCharacter => Boolean(c));
            return createStoryboardRow(index + 1, {
                durationSeconds: Math.max(1, Math.round(r.seconds)),
                plotDescription: r.plot,
                dialogue: r.dialogue,
                shotSize: r.shot_size,
                camera: lines(r.camera, r.transition && `转场：${r.transition}`),
                emotion: r.emotion,
                audioEffects: r.audio,
                characters: names.map((c) => ({ characterName: c.name, characterDescription: c.appearance, characterImageNodeId: nodeOf.get(c.id)?.id })),
                assetBindings: bindings,
                ...(r.start_ms != null ? { sourceStartMs: r.start_ms } : {}),
                ...(r.end_ms != null ? { sourceEndMs: r.end_ms } : {}),
            });
        });
        const script = createCanvasNode(CanvasNodeType.Script, { x: 0, y: 0 }, { storyboard: { rows, visibleColumns: SCRIPT_COLUMNS, referenceNodeIds: [] } });
        const scriptNode = { ...script, title: `第 ${ep.n} 集 · 分镜（${rows.length} 镜）`, position: { x: TEXT_W + GAP, y: summary.position.y }, width: SCRIPT_W, height: Math.min(1400, 120 + rows.length * SCRIPT_ROW_H) };
        const group = frame(`第 ${ep.n} 集 · ${ep.title}`, "分集", [summary, scriptNode]);
        nodes.push(...group);
        y = bottom(group) + GAP * 2;
    }
    return { nodes, connections };
}

/** 需要登记素材的参考图资源。 */
export function remakeCanvasResources(data: RemakeCanvasExport) {
    const out: Array<{ resourceId: string; title: string; category: string }> = [];
    for (const c of data.characters) if (c.image) out.push({ resourceId: c.image.resource_id, title: `人物 · ${c.name}`, category: "character" });
    for (const l of data.locations) if (l.image) out.push({ resourceId: l.image.resource_id, title: `场景 · ${l.name}`, category: "environment" });
    for (const p of data.props) if (p.image) out.push({ resourceId: p.image.resource_id, title: `道具 · ${p.name}`, category: "prop" });
    return out;
}

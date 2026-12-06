// tumeiai: 视频复刻「导入画布」的副作用：取 drama 整理好的数据、为参考图登记素材、新建画布写入节点与连线。
import { buildRemakeCanvas, remakeCanvasResources, type RemakeCanvasExport } from "@/lib/canvas/remake-canvas-import";
import { http } from "@/services/api/request";
import { remakePost } from "@/services/api/remake-fastai";
import { createCanvasProjectWithRemoteSync, loadAssetsForUse } from "@/services/user-data-sync";

const ASSET_BATCH = 64;

async function registerAssets(items: Array<{ resourceId: string; title: string; category: string }>) {
    const assetIds = new Map<string, string>();
    for (let offset = 0; offset < items.length; offset += ASSET_BATCH) {
        const { assets } = await http.post<{ assets: Array<{ resourceId: string; assetId: string }> }>("/canvas-assets", { resources: items.slice(offset, offset + ASSET_BATCH) });
        for (const asset of assets) assetIds.set(asset.resourceId, asset.assetId);
    }
    if (assetIds.size) await loadAssetsForUse([...new Set(assetIds.values())]);
    return assetIds;
}

/** 返回新画布 ID 与提示（上传失败的参考图等）。 */
export async function importRemakeToCanvas(pid: string, episodes: number[], title: string) {
    const { result } = await remakePost<{ result: RemakeCanvasExport }>(`/p/${pid}/canvas`, { episodes }, { timeout: 300_000 });
    const assetIds = await registerAssets(remakeCanvasResources(result));
    const { nodes, connections } = buildRemakeCanvas(result, { assetIdOf: (resourceId) => assetIds.get(resourceId) });
    const created = await createCanvasProjectWithRemoteSync(title || result.title, undefined, { nodes, connections });
    const warnings = [...result.warnings];
    if (created.syncError) warnings.push("画布已在本机创建，云端保存稍后自动重试");
    return { id: created.id, warnings, counts: { characters: result.characters.length, relationships: result.relationships.length, locations: result.locations.length, props: result.props.length, episodes: result.episodes.length } };
}

// tumeiai: 视频工作台的参考素材合计上限。各类上限之和是天花板，型号另有合计上限（maxTotalReferences，
// 随上游 max_references 同步）时取更小的。
type ReferenceLimits = { maxImages: number; maxVideos: number; maxAudios: number; maxTotalReferences?: number };

export function videoReferenceTotalLimit(references: ReferenceLimits | undefined) {
    if (!references) return 0;
    const sum = references.maxImages + references.maxVideos + references.maxAudios;
    return references.maxTotalReferences ? Math.min(sum, references.maxTotalReferences) : sum;
}

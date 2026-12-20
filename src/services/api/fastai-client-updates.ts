// fastai：客户端发布（产品线、品牌产品、发布记录、分片上传、签名）与公开下载目录接口。
// Release / Asset / Envelope 沿用原升级服务的 snake_case 字段；产品线与产品用 camelCase。
import { compactApiParams, http } from "./request";

export const CLIENT_TARGETS = ["windows/x64", "macos/universal", "macos/arm64", "macos/x64", "renderer/any"] as const;
export type ClientTarget = (typeof CLIENT_TARGETS)[number];

export const CLIENT_TARGET_LABELS: Record<string, string> = {
    "windows/x64": "Windows 64 位",
    "macos/universal": "macOS 通用版",
    "macos/arm64": "macOS Apple 芯片",
    "macos/x64": "macOS Intel 芯片",
    "renderer/any": "页面包",
    "android/any": "Android",
    "android/arm64": "Android",
};

export interface ClientAsset {
    platform: string;
    arch: string;
    name: string;
    url: string;
    size_bytes: number;
    sha256: string;
}

export type ClientReleaseStatus = "draft" | "ready" | "published" | "withdrawn";

export interface ClientReleaseEnvelope {
    manifest_base64: string;
    signature: string;
    key_id: string;
}

export interface ClientRelease {
    id: number;
    product_id: string;
    version: string;
    channel: string;
    notes: string;
    status: ClientReleaseStatus;
    assets: ClientAsset[];
    required_targets: string[];
    options: { mandatory: boolean; runtime_sha256?: string };
    envelope?: ClientReleaseEnvelope;
    created_at: string;
    published_at?: string;
}

export interface ProductLine {
    id: string;
    name: string;
    description: string;
    defaultTargets: string[];
    /** 公开下载页默认展示的平台产品；代理域名或代理参数命中时才展示代理产品。 */
    defaultProductId: string;
    enabled: boolean;
    sortOrder: number;
    createdAt: string;
}

export interface ProductLineInput {
    id?: string;
    name: string;
    description?: string;
    defaultTargets: string[];
    defaultProductId?: string;
    enabled: boolean;
    sortOrder?: number;
}

export type ClientSigningMode = "server" | "offline";

export interface ClientProduct {
    productId: string;
    productLineId: string;
    name: string;
    clientKey: string;
    appId: string;
    downloadSegment: string;
    manifestSchema: 1 | 2;
    signingMode: ClientSigningMode;
    keyId: string;
    assetBaseUrl: string;
    ownerPartnerId: string | null;
    /** 显示在公开下载页的说明，留空时用产品线说明。 */
    description: string;
    /** 代理自己的下载页域名（主机名），访问这些域名时下载页展示本产品。 */
    domains: string[];
    allowedTargets: string[];
    enabled: boolean;
    sortOrder: number;
    createdAt: string;
}

export type ClientProductInput = Omit<ClientProduct, "createdAt" | "sortOrder"> & { sortOrder?: number };

export interface ClientSigningKey {
    keyId: string;
    publicKey: string;
    hasPrivateKey: boolean;
    createdAt: string;
}

export interface CreateReleaseInput {
    version: string;
    notes: string;
    required_targets: string[];
    options: { mandatory: boolean };
    channel?: string;
}

export interface CatalogProduct {
    productId: string;
    name: string;
    downloadSegment: string;
    description: string;
    current: ClientRelease | null;
    installer: ClientRelease | null;
}

export interface CatalogProductLine {
    id: string;
    name: string;
    description: string;
    /** platform：平台默认产品；agent：按代理域名或参数选中的代理产品。 */
    source: "platform" | "agent";
    products: CatalogProduct[];
}

/** 下载页的选择条件：product / agent 来自网址参数，host 是当前访问的域名。 */
export interface ClientCatalogQuery {
    product?: string;
    agent?: string;
    host?: string;
}

export interface ClientUpdatesCatalog {
    productLines: CatalogProductLine[];
}

export interface AssetChunkResult {
    complete: boolean;
    next_offset: number;
    release?: ClientRelease;
}

const enc = (value: string | number) => encodeURIComponent(String(value));

export const listProductLines = () => http.get<ProductLine[]>("/admin/fastai/clients/product-lines");
export const createProductLine = (input: ProductLineInput) => http.post<ProductLine>("/admin/fastai/clients/product-lines", input);
export const updateProductLine = (lineId: string, input: ProductLineInput) => http.patch<ProductLine>(`/admin/fastai/clients/product-lines/${enc(lineId)}`, input);

export const listClientProducts = () => http.get<ClientProduct[]>("/admin/fastai/clients/products");
export const createClientProduct = (input: ClientProductInput) => http.post<ClientProduct>("/admin/fastai/clients/products", input);
export const updateClientProduct = (productId: string, input: ClientProductInput) => http.patch<ClientProduct>(`/admin/fastai/clients/products/${enc(productId)}`, input);

export const listClientReleases = (productId: string) => http.get<ClientRelease[]>(`/admin/fastai/clients/products/${enc(productId)}/releases`);
export const createClientRelease = (productId: string, input: CreateReleaseInput) => http.post<ClientRelease>(`/admin/fastai/clients/products/${enc(productId)}/releases`, input);
export const createClientReleaseBatch = (input: CreateReleaseInput & { product_ids: string[] }) => http.post<ClientRelease[]>("/admin/fastai/clients/releases/batch", input);
export const updateClientReleaseOptions = (releaseId: number, input: { notes: string; mandatory: boolean }) => http.post<ClientRelease>(`/admin/fastai/clients/releases/${enc(releaseId)}/options`, input);
export const getClientReleaseManifest = (releaseId: number) => http.get<unknown>(`/admin/fastai/clients/releases/${enc(releaseId)}/manifest`);
export const prepareClientRelease = (releaseId: number) => http.post<ClientRelease>(`/admin/fastai/clients/releases/${enc(releaseId)}/prepare`, {}, { timeout: 120_000 });
export const validateClientRelease = (releaseId: number, envelope: ClientReleaseEnvelope) => http.post<ClientRelease>(`/admin/fastai/clients/releases/${enc(releaseId)}/validate`, envelope);
export const publishClientRelease = (releaseId: number) => http.post<{ published: boolean }>(`/admin/fastai/clients/releases/${enc(releaseId)}/publish`, {});
export const withdrawClientRelease = (releaseId: number, reason: string) => http.post<{ withdrawn: boolean }>(`/admin/fastai/clients/releases/${enc(releaseId)}/withdraw`, { reason });

export const listClientSigningKeys = () => http.get<ClientSigningKey[]>("/admin/fastai/clients/signing-keys");
export const createClientSigningKey = (input: { keyId: string; publicKey: string }) => http.post<ClientSigningKey>("/admin/fastai/clients/signing-keys", input);

export const getClientUpdatesCatalog = (query: ClientCatalogQuery = {}) => http.get<ClientUpdatesCatalog>("/fastai/clients/catalog", { params: compactApiParams({ ...query }), session: "public" });

export const CLIENT_UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;

export function randomUploadId() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function uploadAssetChunk(releaseId: number, query: { upload_id: string; offset: number; total: number; platform: string; arch: string; name: string }, chunk: Blob, signal?: AbortSignal) {
    return http.post<AssetChunkResult>(`/admin/fastai/clients/releases/${enc(releaseId)}/assets`, chunk, {
        params: query,
        headers: { "Content-Type": "application/octet-stream" },
        timeout: 10 * 60_000,
        signal,
    });
}

/**
 * 按 8 MB 分片顺序上传一个平台的安装包。服务端返回的 next_offset 为准（断点续传：
 * 同一 upload_id 重试时服务端可能已收到更多字节）。返回最后一片的结果（含更新后的 release）。
 */
export async function uploadClientAsset(releaseId: number, target: { platform: string; arch: string }, file: File, options: { uploadId?: string; onProgress?: (uploaded: number, total: number) => void; signal?: AbortSignal } = {}) {
    const uploadId = options.uploadId || randomUploadId();
    const total = file.size;
    let offset = 0;
    for (;;) {
        const end = Math.min(offset + CLIENT_UPLOAD_CHUNK_BYTES, total);
        const result = await uploadAssetChunk(releaseId, { upload_id: uploadId, offset, total, platform: target.platform, arch: target.arch, name: file.name }, file.slice(offset, end), options.signal);
        if (result.complete) {
            options.onProgress?.(total, total);
            return result;
        }
        const next = Number(result.next_offset);
        if (!Number.isFinite(next) || next < 0 || next > total || next === offset) throw new Error("上传进度异常，请重试");
        offset = next;
        options.onProgress?.(offset, total);
    }
}

export const CLIENT_RELEASE_STATUS_LABELS: Record<ClientReleaseStatus, string> = {
    draft: "草稿",
    ready: "已签名待发布",
    published: "已发布",
    withdrawn: "已撤回",
};

export function clientAssetLabel(asset: Pick<ClientAsset, "platform" | "arch">) {
    return CLIENT_TARGET_LABELS[`${asset.platform}/${asset.arch}`] || `${asset.platform} ${asset.arch}`;
}

export function formatClientBytes(bytes: number) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "";
    const units = ["B", "KB", "MB", "GB"];
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit += 1;
    }
    return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

/** 安装包下载链接：assets[].url 已是完整地址时直接用；相对路径按当前站点解析。 */
export function clientAssetHref(asset: Pick<ClientAsset, "url">) {
    try {
        return new URL(asset.url, window.location.origin).toString();
    } catch {
        return asset.url;
    }
}

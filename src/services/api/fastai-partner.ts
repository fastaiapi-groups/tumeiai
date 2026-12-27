// fastai：合作伙伴中心（商户 / 代理、卡密与设备、下级代理）与平台管理员的合作伙伴管理接口。
import { compactApiParams, http, type ApiParams } from "./request";
import type { ClientRelease } from "./fastai-client-updates";

export type PartnerRole = "merchant" | "agent";
export type PartnerApprovalStatus = "pending" | "approved" | "rejected";
export type PartnerCapability = "license" | "client_brand" | "api_agent";

export interface Partner {
    id: string;
    userId: string;
    role: PartnerRole;
    merchantId: string;
    parentId: string | null;
    displayName: string;
    approvalStatus: PartnerApprovalStatus;
    rejectionReason: string;
    enabled: boolean;
    newapiAgentId: number | null;
    capabilities: PartnerCapability[];
    createdAt: number;
}

export interface PartnerAccount extends Partner {
    parentName: string;
    userName: string;
    cardCount: number;
}

export type LicenseCardStatus = "valid" | "expired" | "disabled";

export interface LicenseCard {
    id: string;
    code: string;
    merchantId: string;
    merchantName: string;
    agentId: string | null;
    agentName: string;
    product: string;
    clientProductId: string;
    expiresAt: number | null;
    maxDevices: number;
    usedDevices: number;
    enabled: boolean;
    status: LicenseCardStatus;
    soldAt: number | null;
    note: string;
    createdAt: number;
}

export interface LicenseCardDevice {
    deviceId: string;
    activatedAt: number;
    lastSeen: number;
}

export interface PartnerProduct {
    productId: string;
    name: string;
    productLineName: string;
    downloadSegment: string;
    current: ClientRelease | null;
    installer: ClientRelease | null;
}

export interface PartnerMe {
    partner: Partner | null;
    apiAgentCenterUrl: string;
}

export interface PartnerSummary {
    total: number;
    available: number;
    sold: number;
    activated: number;
}

export interface PartnerOption {
    id: string;
    displayName: string;
}

export interface Paged<T> {
    items: T[];
    total: number;
}

export interface PartnerCardFilters {
    q?: string;
    status?: LicenseCardStatus | "";
    sale?: "sold" | "unsold" | "";
    agent?: string;
    merchant?: string;
}

export interface PartnerCardQuery extends PartnerCardFilters {
    page: number;
    pageSize: number;
}

export interface CreateCardsInput {
    count: number;
    days: number;
    maxDevices: number;
    product?: string;
    clientProductId?: string;
    note?: string;
    agentId?: string;
}

/** 商户可改 enabled / sold / agentId / note；代理只能改 sold / agentId。agentId 传 null 表示收回到商户库存。 */
export interface UpdateCardInput {
    enabled?: boolean;
    sold?: boolean;
    agentId?: string | null;
    note?: string;
}

export interface LegacyAccount {
    id: string;
    username: string;
    displayName: string;
    role: PartnerRole;
    legacyMerchantId: string;
    boundUserId: string | null;
    boundAt: number | null;
}

export interface AdminPartnerUpdate {
    approvalStatus?: "approved" | "rejected";
    rejectionReason?: string;
    enabled?: boolean;
    displayName?: string;
    /** 传 0 表示清除关联；不传表示不修改。 */
    newapiAgentId?: number;
}

const params = (query: object) => ({ params: compactApiParams(query as ApiParams) });
const id = (value: string) => encodeURIComponent(value);

export const getPartnerMe = () => http.get<PartnerMe>("/fastai/partner");
export const applyPartner = (input: { displayName: string; inviteCode?: string }) => http.post<{ partner: Partner }>("/fastai/partner/applications", input);
export const getPartnerShop = (shopId: string) => http.get<PartnerOption>(`/fastai/partner/invites/${id(shopId)}`, { session: "public" });
export const bindLegacyPartner = (input: { username: string; password: string }) => http.post<{ partner: Partner }>("/fastai/partner/legacy-bindings", input);

export const listPartnerAccounts = (query: { page: number; pageSize: number; approval?: string; role?: string }) => http.get<Paged<PartnerAccount>>("/fastai/partner/accounts", params(query));
export const updatePartnerAccount = (accountId: string, input: { enabled?: boolean; displayName?: string }) => http.patch<Record<string, never>>(`/fastai/partner/accounts/${id(accountId)}`, input);
export const listPartnerAgents = () => http.get<PartnerOption[]>("/fastai/partner/agents");

export const getPartnerSummary = (merchant?: string) => http.get<PartnerSummary>("/fastai/partner/summary", params({ merchant }));
export const listPartnerCards = (query: PartnerCardQuery) => http.get<Paged<LicenseCard>>("/fastai/partner/cards", params(query));
export const createPartnerCards = (input: CreateCardsInput) => http.post<{ count: number }>("/fastai/partner/cards", input);
export const updatePartnerCard = (cardId: string, input: UpdateCardInput) => http.patch<Record<string, never>>(`/fastai/partner/cards/${id(cardId)}`, input);
export const deletePartnerCard = (cardId: string) => http.delete<Record<string, never>>(`/fastai/partner/cards/${id(cardId)}`);
export const listPartnerCardDevices = (cardId: string) => http.get<LicenseCardDevice[]>(`/fastai/partner/cards/${id(cardId)}/devices`);
export const unbindPartnerCardDevices = (cardId: string, deviceIds: string[]) => http.post<{ count: number }>(`/fastai/partner/cards/${id(cardId)}/devices/unbind`, { deviceIds });
export const listPartnerProducts = () => http.get<PartnerProduct[]>("/fastai/partner/products");

/** CSV 不走信封，单次最多 10000 条；返回 Blob 由调用方触发下载。 */
export async function exportPartnerCards(filters: PartnerCardFilters) {
    const response = await http.raw<Blob>({ method: "get", url: "/fastai/partner/cards/export", params: compactApiParams(filters as ApiParams), responseType: "blob" });
    return response.data;
}

export const listAdminPartners = (query: { page: number; pageSize: number; approval?: string; role?: string; q?: string }) => http.get<Paged<PartnerAccount>>("/admin/fastai/partners", params(query));
export const createAdminPartner = (input: { account: string; displayName: string }) => http.post<{ partner: Partner }>("/admin/fastai/partners", input);
export const updateAdminPartner = (partnerId: string, input: AdminPartnerUpdate) => http.patch<{ partner: Partner }>(`/admin/fastai/partners/${id(partnerId)}`, input);
export const setAdminPartnerCapabilities = (partnerId: string, capabilities: PartnerCapability[]) => http.put<{ partner: Partner }>(`/admin/fastai/partners/${id(partnerId)}/capabilities`, { capabilities });
/** 管理员代商户生成卡密，进入该商户库存。 */
export const createAdminPartnerCards = (merchantId: string, input: CreateCardsInput) => http.post<{ count: number }>(`/admin/fastai/partners/${id(merchantId)}/cards`, input);
export const listAdminLegacyAccounts = () => http.get<LegacyAccount[]>("/admin/fastai/legacy-accounts");

export const PARTNER_CAPABILITY_LABELS: Record<PartnerCapability, string> = {
    license: "卡密分销",
    client_brand: "品牌客户端",
    api_agent: "API 代理",
};

export const PARTNER_ROLE_LABELS: Record<PartnerRole, string> = { merchant: "商户", agent: "代理" };

export const PARTNER_APPROVAL_LABELS: Record<PartnerApprovalStatus, string> = { pending: "待审批", approved: "已通过", rejected: "已拒绝" };

export const LICENSE_CARD_STATUS_LABELS: Record<LicenseCardStatus, string> = { valid: "有效", expired: "已过期", disabled: "已停用" };

// fastai：游客可见的站点公开信息（联系方式、隐私政策、退款说明、支付宝单笔上限）与公开价格。
import { http } from "@/services/api/request";

export type FastaiPublicSiteInfo = {
    brandName: string;
    contactEmail: string;
    contactNote: string;
    privacyPolicyTitle: string;
    privacyPolicyContent: string;
    refundPolicyContent: string;
    /** 支付宝单笔上限（分），0 表示不限。 */
    alipaySingleLimitFen: number;
    /** 支付宝渠道已启用并配置；未接入时价格页不承诺支付宝。 */
    alipayEnabled?: boolean;
    /** 经 new-api 开放的扫码充值方式名称（如「支付宝」「微信支付」）。 */
    scanPayMethods?: string[];
};

export type FastaiSitePublicInfoSetting = {
    contactEmail: string;
    contactNote: string;
    privacyPolicyTitle: string;
    privacyPolicyContent: string;
    refundPolicyContent: string;
    alipaySingleLimitFen: number;
    updatedBy?: string;
    updatedAt?: string;
};

export type FastaiPublicPlanPrice = {
    billingInterval: string;
    intervalCount: number;
    currency: string;
    amountMinor: number;
    listAmountMinor?: number;
    includedMicrocredits: number;
    trialDays?: number;
};

export type FastaiPublicPricePlan = {
    name: string;
    tagline?: string;
    description?: string;
    badgeText?: string;
    featured: boolean;
    features: string[];
    prices: FastaiPublicPlanPrice[];
};

export type FastaiPublicTopupProduct = {
    name: string;
    description?: string;
    kind: string;
    currency: string;
    amountFen: number;
    creditsMicrocredits: number;
    storageBytes?: number;
    storageDurationDays?: number;
};

export type FastaiPublicPricing = {
    subscriptionEnabled: boolean;
    plans: FastaiPublicPricePlan[];
    topupProducts: FastaiPublicTopupProduct[];
};

export function getFastaiPublicSiteInfo() {
    return http.get<{ info: FastaiPublicSiteInfo }>("/public/fastai/site-info", { session: "public" });
}

export function getFastaiPublicPricing(locale = "zh-CN") {
    return http.get<{ pricing: FastaiPublicPricing }>(`/public/fastai/pricing?locale=${encodeURIComponent(locale)}`, { session: "public" });
}

export function getAdminFastaiSiteInfo() {
    return http.get<{ setting: FastaiSitePublicInfoSetting }>("/admin/fastai/site-info");
}

export function updateAdminFastaiSiteInfo(input: FastaiSitePublicInfoSetting) {
    return http.put<{ setting: FastaiSitePublicInfoSetting }>("/admin/fastai/site-info", input);
}

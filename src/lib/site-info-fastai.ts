// fastai：站点公开信息的缓存读取与支付宝单笔上限判断（纯函数 + 模块级缓存，不依赖 React）。
import { getFastaiPublicSiteInfo, type FastaiPublicSiteInfo } from "@/services/api/site-info-fastai";

let cached: Promise<FastaiPublicSiteInfo> | null = null;

/** 同一页面只请求一次；失败后允许下次重试。 */
export function loadFastaiSiteInfo(): Promise<FastaiPublicSiteInfo> {
    if (!cached) {
        cached = getFastaiPublicSiteInfo()
            .then((result) => result.info)
            .catch((error) => {
                cached = null;
                throw error;
            });
    }
    return cached;
}

/** 后台改完配置后让本页重新读取。 */
export function resetFastaiSiteInfoCache() {
    cached = null;
}

/** 支付宝单笔上限：limitFen 为 0 或未知时不限。 */
export function exceedsAlipaySingleLimit(chargeAmountFen: number, limitFen: number | null | undefined): boolean {
    return Boolean(limitFen && limitFen > 0 && chargeAmountFen > limitFen);
}

export function formatYuanFastai(fen: number): string {
    return fen % 100 === 0 ? String(fen / 100) : (fen / 100).toFixed(2);
}

/** 纯文本正文按空行分段。 */
export function splitPolicyParagraphs(content: string): string[] {
    return content
        .trim()
        .split(/\n\s*\n/)
        .map((item) => item.trim())
        .filter(Boolean);
}

const ALIPAY_PROVIDER_ID = "alipay-page-pay";

/** 支付宝入口在当前套餐金额下是否超过单笔上限（只判断支付宝电脑网站支付渠道）。 */
export function alipayOptionOverLimitFastai(providerId: string, charge: { amountFen: number; currency: string } | null, limitFen: number | null | undefined): boolean {
    return providerId === ALIPAY_PROVIDER_ID && Boolean(charge && charge.currency === "CNY" && exceedsAlipaySingleLimit(charge.amountFen, limitFen));
}

export function alipayOverLimitTextFastai(limitFen: number | null | undefined): string {
    return `支付宝单笔最多支付 ${formatYuanFastai(limitFen || 0)} 元，请选择较小的套餐或改用其他支付方式`;
}

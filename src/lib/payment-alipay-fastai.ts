// fastai：支付宝电脑网站支付的判定与展示名（纯函数，供充值入口和支付弹框共用）。
import type { PaymentOrder } from "@/services/api/payments";

export const ALIPAY_PAGE_PROVIDER_FASTAI = "alipay-page-pay";

/** 支付宝电脑网站支付订单：不整页跳转，改为在弹框里嵌入二维码。 */
export function isAlipayEmbeddedCheckoutFastai(order: PaymentOrder | null | undefined): boolean {
    return Boolean(order && order.providerId === ALIPAY_PAGE_PROVIDER_FASTAI && order.checkout.mode === "redirect" && order.checkout.url);
}

/** 用户端支付按钮上显示“支付宝”，后台仍保留插件全名。 */
export function paymentProviderNameFastai(provider: { id: string; name: string }): string {
    return provider.id === ALIPAY_PAGE_PROVIDER_FASTAI ? "支付宝" : provider.name;
}

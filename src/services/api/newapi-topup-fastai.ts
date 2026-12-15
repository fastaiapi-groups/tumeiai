// fastai：个人钱包扫码充值（图灵后端代用户在 new-api 下单，回调与入账都在 new-api）。
import { http } from "@/services/api/request";

export type FastaiTopupMethod = { type: "alipay" | "wxpay" | string; name: string };
export type FastaiTopupQuote = { amount: number; money: string };

export type FastaiTopupInfo = {
    enabled: boolean;
    methods: FastaiTopupMethod[];
    minTopup: number;
    maxTopup: number;
    quotes: FastaiTopupQuote[];
};

/** ready 有二维码；uncertain 下单结果未知，可重试同一订单；paid 已到账。 */
export type FastaiTopupState = "ready" | "pending" | "uncertain" | "paid" | "expired" | "failed";

export type FastaiTopupOrder = {
    tradeNo: string;
    paymentMethod: string;
    credits: number;
    money: string;
    state: FastaiTopupState;
    qrCode?: string;
    message?: string;
};

export function getFastaiTopupInfo() {
    return http.get<{ info: FastaiTopupInfo }>("/fastai/newapi-topup/info");
}

export function createFastaiTopupOrder(input: { amount: number; paymentMethod: string; requestId: string }) {
    return http.post<{ order: FastaiTopupOrder }>("/fastai/newapi-topup/orders", input);
}

export function getFastaiTopupOrder(tradeNo: string) {
    return http.get<{ order: FastaiTopupOrder }>(`/fastai/newapi-topup/orders/${encodeURIComponent(tradeNo)}`);
}

export function checkFastaiTopupOrder(tradeNo: string) {
    return http.post<{ order: FastaiTopupOrder }>(`/fastai/newapi-topup/orders/${encodeURIComponent(tradeNo)}/check`);
}

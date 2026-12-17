// fastai：支付宝电脑网站支付在站内弹框里显示嵌入式二维码（qr_pay_mode=4），用户不离开网站。
//
// iframe 加载 /api/payments/orders/:id/checkout，由后端 302 到签名后的支付宝网关地址；金额与订单号都来自服务端订单。
// sandbox 不给 allow-top-navigation，支付宝页面无法把整站跳走；到账由弹框轮询订单状态确认。
import { App } from "antd";
import { useEffect, useRef } from "react";

import { ALIPAY_PAGE_PROVIDER_FASTAI } from "@/lib/payment-alipay-fastai";
import type { PaymentOrder } from "@/services/api/payments";

import "../payment-checkout-code.css";

const PENDING_STATUSES = ["created", "pending", "closing"];

export function AlipayEmbeddedCheckoutFastai({ order }: { order: PaymentOrder }) {
    const url = order.checkout.url || "";
    return (
        <div className="payment-checkout-code">
            <iframe
                key={order.id}
                src={url}
                title="支付宝扫码支付"
                width={208}
                height={208}
                scrolling="no"
                sandbox="allow-scripts allow-same-origin allow-forms"
                style={{ display: "block", width: 208, height: 208, border: 0, overflow: "hidden", background: "#ffffff" }}
            />
        </div>
    );
}

/** 支付宝订单从待支付变为已到账时自动关闭弹框并提示；直接打开已到账订单时不自动关闭。 */
export function useAlipayAutoCloseFastai(order: PaymentOrder | null, open: boolean, close: () => void, successText: (order: PaymentOrder) => string) {
    const { message } = App.useApp();
    const previous = useRef<{ id: string; status: string } | null>(null);
    useEffect(() => {
        const last = previous.current;
        previous.current = order ? { id: order.id, status: order.status } : null;
        if (!open || !order || order.providerId !== ALIPAY_PAGE_PROVIDER_FASTAI || order.status !== "credited") return;
        if (!last || last.id !== order.id || !PENDING_STATUSES.includes(last.status)) return;
        close();
        message.success(successText(order));
    }, [open, order?.id, order?.status]);
}

// fastai：钱包「扫码充值余额」——在 new-api 下单，站内弹框显示支付宝 / 微信二维码。
// 订单、回调与入账都在 new-api（同一订单只入账一次）；到账后个人余额即「本地 + new-api」的合计，直接可用。
import { useQuery } from "@tanstack/react-query";
import { App, Button, InputNumber, Modal } from "antd";
import { Check, QrCode, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { PaymentBrandIcon } from "@/components/payment-brand-icons";
import { PaymentCheckoutCode } from "@/components/payment-checkout-code";
import { cn } from "@/lib/utils";
import { checkFastaiTopupOrder, createFastaiTopupOrder, getFastaiTopupInfo, getFastaiTopupOrder, type FastaiTopupOrder } from "@/services/api/newapi-topup-fastai";
import { useCustomSiteBrand } from "@/lib/site-brand-fastai";

import "./wallet-scan-topup-fastai.css";

const POLL_MS = 3000;
export const fastaiTopupInfoQueryKey = ["fastai-newapi-topup-info"] as const;

const METHOD_LABEL: Record<string, { name: string; providerId: string }> = {
    alipay: { name: "支付宝", providerId: "epay-alipay" },
    wxpay: { name: "微信支付", providerId: "epay-wxpay" },
};

function newRequestId() {
    return crypto.randomUUID().replaceAll("-", "");
}

function errorText(reason: unknown) {
    return reason instanceof Error && reason.message ? reason.message : "在线充值暂时不可用，请稍后再试";
}

export function WalletScanTopupFastai({ onCredited }: { onCredited: () => void | Promise<void> }) {
    const { message } = App.useApp();
    const infoQuery = useQuery({ queryKey: fastaiTopupInfoQueryKey, queryFn: async () => (await getFastaiTopupInfo()).info, staleTime: 60_000, retry: false });
    const info = infoQuery.data;
    const [amount, setAmount] = useState<number | null>(null);
    const [method, setMethod] = useState("");
    const [order, setOrder] = useState<FastaiTopupOrder | null>(null);
    const [creating, setCreating] = useState(false);
    const [checking, setChecking] = useState(false);
    // 同一次「去支付」（金额 + 方式不变）重试用同一个请求号，new-api 返回同一订单，不会重复下单。
    const requestRef = useRef({ key: "", id: "" });
    const creditedRef = useRef("");
    const customBrand = useCustomSiteBrand(); // hook 必须在下方提前 return 之前调用

    useEffect(() => {
        if (!info?.enabled) return;
        if (amount === null && info.quotes.length) setAmount(info.quotes[0].amount);
        if (!info.methods.some((item) => item.type === method)) setMethod(info.methods[0]?.type ?? "");
    }, [info, amount, method]);

    const finish = async (next: FastaiTopupOrder) => {
        setOrder(next);
        // 订单已失效：下次「扫码支付」换新请求号，生成新订单。
        if (next.state === "expired" || next.state === "failed") requestRef.current = { key: "", id: "" };
        if (next.state !== "paid" || creditedRef.current === next.tradeNo) return;
        creditedRef.current = next.tradeNo;
        requestRef.current = { key: "", id: "" };
        message.success(`充值成功，${next.credits} 积分已到账`);
        setOrder(null);
        await onCredited();
    };

    // 弹框打开且未到账时轮询本地订单状态（new-api 收到回调即入账）。
    useEffect(() => {
        if (!order || (order.state !== "ready" && order.state !== "pending")) return;
        const tradeNo = order.tradeNo;
        const timer = window.setInterval(() => {
            getFastaiTopupOrder(tradeNo)
                .then((result) => void finish(result.order))
                .catch(() => undefined);
        }, POLL_MS);
        return () => window.clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [order?.tradeNo, order?.state]);

    if (!info?.enabled) return null;

    const quote = info.quotes.find((item) => item.amount === amount);
    const amountValid = amount !== null && amount >= info.minTopup && (!info.maxTopup || amount <= info.maxTopup);

    const pay = async () => {
        if (!amountValid || !method || amount === null) return;
        const key = `${amount}:${method}`;
        if (requestRef.current.key !== key) requestRef.current = { key, id: newRequestId() };
        setCreating(true);
        try {
            const result = await createFastaiTopupOrder({ amount, paymentMethod: method, requestId: requestRef.current.id });
            if (result.order.state === "uncertain") message.warning(result.order.message || "支付二维码暂时无法获取，请重试");
            await finish(result.order);
        } catch (reason) {
            message.error(errorText(reason));
        } finally {
            setCreating(false);
        }
    };

    const check = async () => {
        if (!order) return;
        setChecking(true);
        try {
            const result = await checkFastaiTopupOrder(order.tradeNo);
            if (result.order.state !== "paid") message.info("暂未查到付款，支付完成后会自动到账");
            await finish(result.order);
        } catch (reason) {
            message.error(errorText(reason));
        } finally {
            setChecking(false);
        }
    };

    const methodLabel = (type: string) => METHOD_LABEL[type]?.name ?? type;

    return (
        <section className="wallet-topup-group is-credits wallet-scan-topup" aria-labelledby="wallet-scan-topup-title">
            <header className="wallet-topup-group-head">
                <span className="wallet-topup-kind-icon is-small" aria-hidden="true">
                    <Wallet />
                </span>
                <div>
                    <h3 id="wallet-scan-topup-title">扫码充值余额</h3>
                    <p>1 元 = 1 积分，扫码付款后自动到账{customBrand ? "" : "，图灵与 API 平台通用"}</p>
                </div>
            </header>
            {info.quotes.length ? (
                <div className="wallet-topup-grid">
                    {info.quotes.map((item) => (
                        <button key={item.amount} type="button" className={cn("wallet-topup-card", amount === item.amount && "is-selected")} aria-pressed={amount === item.amount} onClick={() => setAmount(item.amount)}>
                            <span className="wallet-topup-card-head">
                                <span className="wallet-topup-card-name">{item.amount} 积分</span>
                                {amount === item.amount ? <Check className="wallet-topup-card-check" aria-hidden="true" /> : null}
                            </span>
                            <span className="wallet-topup-card-price">¥{item.money}</span>
                        </button>
                    ))}
                </div>
            ) : (
                <InputNumber className="wallet-scan-topup-amount" min={info.minTopup} max={info.maxTopup || undefined} precision={0} value={amount} onChange={(value) => setAmount(value ?? null)} addonAfter="积分" />
            )}
            <div className="wallet-scan-topup-actions">
                <div className="workspace-wallet-providers" role="radiogroup" aria-label="支付方式">
                    {info.methods.map((item) => (
                        <button key={item.type} type="button" role="radio" aria-checked={method === item.type} className={method === item.type ? "is-selected" : ""} onClick={() => setMethod(item.type)}>
                            <PaymentBrandIcon providerId={METHOD_LABEL[item.type]?.providerId ?? item.type} compact />
                            {methodLabel(item.type)}
                        </button>
                    ))}
                </div>
                <Button type="primary" icon={<QrCode />} loading={creating} disabled={!amountValid || !method} onClick={() => void pay()}>
                    {quote ? `扫码支付 ¥${quote.money}` : "扫码支付"}
                </Button>
            </div>

            <Modal open={Boolean(order)} title={`${methodLabel(order?.paymentMethod ?? "")}扫码支付`} footer={null} width={360} centered destroyOnHidden onCancel={() => setOrder(null)}>
                {order ? (
                    <div className="wallet-scan-topup-checkout">
                        {order.qrCode ? <PaymentCheckoutCode value={order.qrCode} /> : <p className="wallet-scan-topup-note">{order.message || "支付二维码暂时无法获取"}</p>}
                        <strong>¥{order.money}</strong>
                        <span className="wallet-scan-topup-note">
                            请使用{methodLabel(order.paymentMethod)}扫码，付款后 {order.credits} 积分自动到账
                        </span>
                        {order.state === "uncertain" ? (
                            <Button type="primary" loading={creating} onClick={() => void pay()}>
                                重新获取二维码
                            </Button>
                        ) : (
                            <Button loading={checking} onClick={() => void check()}>
                                我已支付
                            </Button>
                        )}
                        {order.state === "expired" || order.state === "failed" ? <span className="wallet-scan-topup-note">订单已失效，请关闭后重新下单</span> : null}
                    </div>
                ) : null}
            </Modal>
        </section>
    );
}

// fastai: 请求明细默认视图直接显示用户实际扣了多少积分；账务视图和全部视图已有预授权、实收两列。
import { formatCredits } from "@/constant/credits";
import type { ApiCallLog } from "@/services/api/auth";
import { logBillingLabel } from "./log-view";

type ChargeLog = Pick<ApiCallLog, "billable" | "billingAvailable" | "billingStatus" | "billingReservedMicrocredits" | "billingSettledMicrocredits">;

/** 只有已结算订单才是实扣；已退回为 0，其余状态只是预扣。 */
export function fastaiUserCharge(log: ChargeLog): { amount: string; note: string } | undefined {
    if (!log.billable || !log.billingAvailable) return undefined;
    if (log.billingStatus === "settled") return { amount: formatCredits(log.billingSettledMicrocredits ?? 0), note: "实扣" };
    if (log.billingStatus === "refunded") return { amount: formatCredits(0), note: "已退回" };
    const reserved = formatCredits(log.billingReservedMicrocredits);
    return { amount: reserved, note: log.billingStatus === "uncertain" ? "预扣 · 待核对" : "预扣" };
}

export function FastaiUserChargeCell({ log }: { log: ApiCallLog }) {
    const charge = fastaiUserCharge(log);
    if (!charge) return <span className="admin-log-secondary">{logBillingLabel(log)}</span>;
    return (
        <div className="admin-log-stack">
            <span>{charge.amount}</span>
            <span className="admin-log-secondary">{charge.note}</span>
        </div>
    );
}

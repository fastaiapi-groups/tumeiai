import { expect, test } from "bun:test";

import { fastaiUserCharge } from "../src/pages/admin/logs/fastai-log-user-charge";
import { getLogColumns } from "../src/pages/admin/logs/log-columns";

const log = { billable: true, billingAvailable: true, billingReservedMicrocredits: 2_200_000 };

test("用户扣费区分实扣、退回和预扣", () => {
    expect(fastaiUserCharge({ ...log, billingStatus: "settled", billingSettledMicrocredits: 2_100_000 })).toEqual({ amount: "2.1", note: "实扣" });
    expect(fastaiUserCharge({ ...log, billingStatus: "settled", billingSettledMicrocredits: 0 })).toEqual({ amount: "0", note: "实扣" });
    expect(fastaiUserCharge({ ...log, billingStatus: "refunded" })).toEqual({ amount: "0", note: "已退回" });
    expect(fastaiUserCharge({ ...log, billingStatus: "running" })).toEqual({ amount: "2.2", note: "预扣" });
    expect(fastaiUserCharge({ ...log, billingStatus: "uncertain" })).toEqual({ amount: "2.2", note: "预扣 · 待核对" });
    expect(fastaiUserCharge({ ...log, billable: false })).toBeUndefined();
    expect(fastaiUserCharge({ ...log, billingAvailable: false })).toBeUndefined();
});

test("默认视图有用户扣费列，其他视图沿用预授权和实收", () => {
    const keys = (view: "troubleshoot" | "billing" | "all") =>
        getLogColumns(
            view,
            () => {},
            () => {},
        ).map((column) => column.key);
    expect(keys("troubleshoot")).toContain("userCharge");
    for (const view of ["billing", "all"] as const) {
        expect(keys(view)).not.toContain("userCharge");
        expect(keys(view)).toEqual(expect.arrayContaining(["reserved", "settled"]));
    }
});

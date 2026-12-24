import { expect, test } from "bun:test";

import { promptPanelShift } from "../src/lib/canvas/reveal-prompt-panel-fastai";
import { money } from "../src/pages/remake/remake-shared";

const view = { top: 0, bottom: 868 };

test("生成面板超出窗口时上移到刚好看得见", () => {
    expect(promptPanelShift({ top: 600, bottom: 945 }, view)).toBe(93);
    expect(promptPanelShift({ top: 300, bottom: 700 }, view)).toBe(0);
    expect(promptPanelShift({ top: 900, bottom: 1200 }, view)).toBe(0);
});

test("复刻费用为零或极小时不显示一串零", () => {
    expect(money(0)).toBe("$0");
    expect(money(0.00003)).toBe("<$0.0001");
    expect(money(0.0123)).toBe("$0.0123");
    expect(money(null)).toBe("—");
});

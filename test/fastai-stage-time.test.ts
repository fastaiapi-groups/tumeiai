import { expect, test } from "bun:test";

import { launcherClearance } from "../src/components/canvas/agent-launcher-clearance-fastai";
import { formatElapsed } from "../src/pages/manju-batch/fastai-stage-time";

test("步骤耗时按秒、分秒、小时分显示", () => {
    expect([400, 45_900, 60_000, 192_000, 3_900_000].map(formatElapsed)).toEqual(["不到1秒", "45秒", "1分00秒", "3分12秒", "1小时05分"]);
});

test("悬浮助手让开右侧固定栏，单栏布局不动", () => {
    expect(launcherClearance({ left: 1060, width: 380 }, 1440)).toBe(404);
    expect(launcherClearance({ left: 0, width: 700 }, 700)).toBe(0);
    expect(launcherClearance({ left: 0, width: 0 }, 1440)).toBe(0);
});

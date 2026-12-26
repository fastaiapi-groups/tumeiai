import { expect, test } from "bun:test";

test("作品区标题栏不会被压缩，窄窗口下导出按钮不盖住流程步骤", async () => {
    const css = await Bun.file(new URL("../src/pages/ecommerce/output-gallery.css", import.meta.url)).text();
    const rule = /\.commerce-output-gallery-header \{([^}]*)\}/.exec(css)?.[1] || "";
    expect(rule).toContain("flex-wrap: wrap");
    expect(rule).toMatch(/\n\s*flex: none;/);
});

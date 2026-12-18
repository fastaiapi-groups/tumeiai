import { describe, expect, test } from "bun:test";
import { renderPromotionEmail } from "@/pages/admin/promotions/promotion-email-layout";
import { parsePromotionLinks } from "@/pages/admin/promotions/promotion-ai-generator";
import { promotionTemplateHTML, promotionTemplates } from "@/pages/admin/promotions/promotion-templates";

describe("promotion email content", () => {
    test("parses named links and drops unsafe ones", () => {
        expect(parsePromotionLinks("设计：https://tumeiai.com\nhttps://tumeiapi.com/docs\njavascript:alert(1)\n无链接")).toEqual([
            { label: "设计", url: "https://tumeiai.com/" },
            { label: "tumeiapi.com", url: "https://tumeiapi.com/docs" },
        ]);
    });

    test("escapes model text and keeps only http links", () => {
        const html = renderPromotionEmail({
            brand: "<b>x</b>",
            headline: '标题"><script>alert(1)</script>',
            intro: "第一行\n第二行",
            heroImage: { src: "javascript:alert(1)", alt: "x" },
            ctas: [
                { text: "去看看", url: "https://example.com/a" },
                { text: "坏链接", url: "data:text/html,1" },
            ],
        });
        expect(html).not.toContain("<script>");
        expect(html).not.toContain("javascript:");
        expect(html).not.toContain("data:text");
        expect(html).toContain("第一行<br>第二行");
        expect(html).toContain('href="https://example.com/a"');
    });

    test("built-in templates render with price rows and both sites", () => {
        expect(promotionTemplates.length).toBeGreaterThanOrEqual(4);
        const priceList = promotionTemplates.find((item) => item.id === "price-list")!;
        const html = promotionTemplateHTML(priceList);
        for (const text of ["SD 2.0 满血版", "¥0.4 / 条", "¥2 / 条", "¥0.003 / 张", "¥0.01 / 秒", "https://tumeiai.com", "https://tumeiapi.com"]) expect(html).toContain(text);
        for (const template of promotionTemplates) expect(promotionTemplateHTML(template)).not.toMatch(/低至|免费|不用白不用|！！/);
    });
});

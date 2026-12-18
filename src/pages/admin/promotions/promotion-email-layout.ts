// 推广邮件统一排版：表格布局 + 行内样式，兼容 QQ、网易、Gmail、Outlook 等不读 <style> 的邮箱。
export type PromotionEmailContent = {
    brand: string;
    headline: string;
    intro: string;
    heroImage?: { src: string; alt: string };
    video?: { url: string; label?: string };
    sections?: Array<{ title: string; body: string }>;
    priceRows?: Array<{ name: string; spec?: string; price: string }>;
    priceNote?: string;
    ctas: Array<{ text: string; url: string; note?: string }>;
    closing?: string;
    accent?: string;
};

const escapeHTML = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const safeUrl = (value: string) => {
    try {
        const url = new URL(value.trim());
        return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
    } catch {
        return "";
    }
};
const text = (value: string) => escapeHTML(value.trim()).replace(/\n/g, "<br>");
const displayHost = (value: string) => {
    try {
        return new URL(value).host.replace(/^www\./, "");
    } catch {
        return value;
    }
};

export function renderPromotionEmail(content: PromotionEmailContent) {
    const accent = /^#[0-9a-f]{6}$/i.test(content.accent || "") ? content.accent! : "#0f766e";
    const font = "font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',Arial,sans-serif;";
    const rows: string[] = [];
    rows.push(`<tr><td style="padding:28px 32px 8px;${font}font-size:13px;color:${accent};font-weight:600;letter-spacing:1px;">${text(content.brand)}</td></tr>`);
    rows.push(`<tr><td style="padding:0 32px 12px;${font}font-size:24px;line-height:1.4;color:#111827;font-weight:700;">${text(content.headline)}</td></tr>`);
    rows.push(`<tr><td style="padding:0 32px 20px;${font}font-size:15px;line-height:1.8;color:#374151;">${text(content.intro)}</td></tr>`);
    const hero = content.heroImage && safeUrl(content.heroImage.src);
    const video = content.video && safeUrl(content.video.url);
    if (hero) {
        const image = `<img src="${escapeHTML(hero)}" alt="${escapeHTML(content.heroImage!.alt)}" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:10px;">`;
        rows.push(`<tr><td style="padding:0 32px 8px;">${video ? `<a href="${escapeHTML(video)}" target="_blank">${image}</a>` : image}</td></tr>`);
    }
    if (video)
        rows.push(`<tr><td style="padding:4px 32px 20px;${font}font-size:14px;"><a href="${escapeHTML(video)}" target="_blank" style="color:${accent};text-decoration:none;font-weight:600;">▶ ${text(content.video!.label || "观看演示视频")}</a></td></tr>`);
    else if (hero) rows.push(`<tr><td style="height:12px;line-height:12px;font-size:0;">&nbsp;</td></tr>`);
    if (content.priceRows?.length) {
        const cells = content.priceRows
            .map(
                (row, index) =>
                    `<tr><td style="padding:12px 14px;${font}font-size:14px;color:#111827;font-weight:600;${index ? "border-top:1px solid #e5e7eb;" : ""}">${text(row.name)}${row.spec ? `<div style="font-weight:400;font-size:12px;color:#6b7280;margin-top:2px;">${text(row.spec)}</div>` : ""}</td><td align="right" style="padding:12px 14px;${font}font-size:15px;color:${accent};font-weight:700;white-space:nowrap;${index ? "border-top:1px solid #e5e7eb;" : ""}">${text(row.price)}</td></tr>`,
            )
            .join("");
        rows.push(`<tr><td style="padding:0 32px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:10px;border-collapse:separate;">${cells}</table></td></tr>`);
        if (content.priceNote) rows.push(`<tr><td style="padding:0 32px 20px;${font}font-size:12px;line-height:1.7;color:#6b7280;">${text(content.priceNote)}</td></tr>`);
    }
    for (const section of content.sections ?? []) {
        rows.push(
            `<tr><td style="padding:4px 32px 16px;${font}"><div style="font-size:16px;font-weight:600;color:#111827;margin-bottom:6px;">${text(section.title)}</div><div style="font-size:14px;line-height:1.8;color:#4b5563;">${text(section.body)}</div></td></tr>`,
        );
    }
    const ctas = content.ctas.filter((cta) => safeUrl(cta.url));
    if (ctas.length) {
        const buttons = ctas
            .map((cta) => {
                const url = safeUrl(cta.url);
                return `<td style="padding:0 12px 12px 0;" valign="top"><a href="${escapeHTML(url)}" target="_blank" style="display:inline-block;padding:11px 22px;background:${accent};color:#ffffff;border-radius:8px;${font}font-size:14px;font-weight:600;text-decoration:none;">${text(cta.text)}</a><div style="${font}font-size:12px;color:#6b7280;margin-top:6px;">${text(cta.note || displayHost(url))}</div></td>`;
            })
            .join("");
        rows.push(`<tr><td style="padding:8px 32px 12px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${buttons}</tr></table></td></tr>`);
    }
    if (content.closing) rows.push(`<tr><td style="padding:8px 32px 28px;${font}font-size:13px;line-height:1.8;color:#6b7280;">${text(content.closing)}</td></tr>`);
    return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${text(content.headline)}</title></head><body style="margin:0;padding:0;background:#f3f4f6;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;"><tr><td align="center" style="padding:24px 12px;"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:14px;">${rows.join("")}</table></td></tr></table></body></html>`;
}

// fastai：游客页底部的站点页脚——价格、协议、隐私、退款入口，客服联系方式，版权与 ICP 备案号。
// 用普通 <a href>，在没有路由的欢迎页（/welcome）里同样可用。
import { SiteComplianceFooter } from "@/components/layout/site-compliance-footer";
import { useFastaiSiteInfo } from "@/hooks/use-fastai-site-info";
import { cn } from "@/lib/utils";

import "./fastai-site-footer.css";

export const FASTAI_PUBLIC_LINKS = [
    { href: "/pricing", label: "价格与充值" },
    { href: "/legal/terms", label: "用户服务协议" },
    { href: "/legal/privacy", label: "隐私政策" },
    { href: "/legal/refund", label: "退款与售后" },
] as const;

/** 只有链接的精简入口，放在首页可见位置。 */
export function FastaiSiteLinks({ className }: { className?: string }) {
    return (
        <nav aria-label="站点信息" className={cn("fastai-site-links", className)}>
            {FASTAI_PUBLIC_LINKS.map((link) => (
                <a key={link.href} href={link.href}>
                    {link.label}
                </a>
            ))}
        </nav>
    );
}

export function FastaiSiteFooter({ className, tone = "default" }: { className?: string; tone?: "default" | "dark" }) {
    const { info } = useFastaiSiteInfo();
    const email = info?.contactEmail?.trim();
    const note = info?.contactNote?.trim();
    return (
        <div className={cn("fastai-site-footer", tone === "dark" && "is-dark", className)}>
            <FastaiSiteLinks />
            {email || note ? (
                <p className="fastai-site-footer-contact">
                    联系我们：
                    {email ? <a href={`mailto:${email}`}>{email}</a> : null}
                    {email && note ? <span aria-hidden>·</span> : null}
                    {note ? <span>{note}</span> : null}
                </p>
            ) : null}
            <SiteComplianceFooter className="fastai-site-footer-compliance" />
        </div>
    );
}

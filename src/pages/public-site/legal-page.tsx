// fastai：公开的《用户服务协议》《隐私政策》《退款与售后说明》。
// 用户服务协议复用后台「登录与注册」的协议条款；隐私政策与退款说明来自后台「站点公开信息」。
import { useEffect, useState } from "react";

import { useFastaiSiteInfo } from "@/hooks/use-fastai-site-info";
import { getAuthSettings } from "@/services/api/auth";
import { useAppearanceStore } from "@/stores/use-appearance-store";

import { PolicyText, PublicSiteLayout } from "./public-site-layout";

export type LegalPageKind = "terms" | "privacy" | "refund";

export default function LegalPage({ kind }: { kind: LegalPageKind }) {
    const brandName = useAppearanceStore((state) => state.appearance.brandName);
    const { info, error } = useFastaiSiteInfo();
    const [terms, setTerms] = useState<{ title: string; content: string } | null>(null);
    const [termsError, setTermsError] = useState("");

    useEffect(() => {
        if (kind !== "terms") return;
        let cancelled = false;
        getAuthSettings()
            .then((settings) => {
                if (cancelled) return;
                const title = (settings.agreementTitle || "").trim().replace(/^《|》$/g, "") || `${brandName}用户服务协议`;
                setTerms({ title, content: settings.agreementContent || "" });
            })
            .catch((reason) => {
                if (!cancelled) setTermsError(reason instanceof Error ? reason.message : "协议加载失败");
            });
        return () => {
            cancelled = true;
        };
    }, [kind, brandName]);

    if (kind === "terms") {
        const title = terms ? `《${terms.title}》` : "用户服务协议";
        return (
            <PublicSiteLayout title={title}>
                {termsError ? <p className="public-site-empty">{termsError}</p> : terms ? <PolicyText content={terms.content} empty="协议条款正在完善中，如有疑问请通过页面底部的联系方式联系我们。" /> : <p className="public-site-empty">正在加载…</p>}
            </PublicSiteLayout>
        );
    }
    const title = kind === "privacy" ? `《${(info?.privacyPolicyTitle || `${brandName}隐私政策`).replace(/^《|》$/g, "")}》` : "退款与售后说明";
    const content = kind === "privacy" ? info?.privacyPolicyContent : info?.refundPolicyContent;
    return <PublicSiteLayout title={title}>{error ? <p className="public-site-empty">{error}</p> : info ? <PolicyText content={content || ""} empty="内容正在完善中。" /> : <p className="public-site-empty">正在加载…</p>}</PublicSiteLayout>;
}

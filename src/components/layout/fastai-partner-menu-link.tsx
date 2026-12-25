// fastai：账户菜单里的「合作伙伴中心」入口。
import { Handshake } from "lucide-react";
import { Link } from "react-router";

import { useCustomSiteBrand } from "@/lib/site-brand-fastai";

export function FastaiPartnerMenuLink({ onNavigate }: { onNavigate: () => void }) {
    if (useCustomSiteBrand()) return null;
    return (
        <Link to="/partner" onClick={onNavigate}>
            <Handshake aria-hidden />
            合作伙伴中心
        </Link>
    );
}

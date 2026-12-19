// fastai：账户菜单里的「合作伙伴中心」入口。
import { Handshake } from "lucide-react";
import { Link } from "react-router";

export function FastaiPartnerMenuLink({ onNavigate }: { onNavigate: () => void }) {
    return (
        <Link to="/partner" onClick={onNavigate}>
            <Handshake aria-hidden />
            合作伙伴中心
        </Link>
    );
}

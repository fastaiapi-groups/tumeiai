// fastai: 侧栏「AI 转绘」入口。开放范围由后台「批量转绘」设置决定，没开放的账号不显示。
import { useQuery } from "@tanstack/react-query";
import { WandSparkles } from "lucide-react";

import { getRedrawAccess } from "@/services/api/redraw-fastai";
import { useUserStore } from "@/stores/use-user-store";

const REDRAW_NAV_ITEM = { id: "redraw", title: "AI 转绘", collapsedTitle: "转绘", icon: WandSparkles, to: "/redraw" };

/** 当前账号能用转绘时返回入口，不能用时返回空数组。 */
export function useFastaiRedrawNav() {
    const user = useUserStore((state) => state.user);
    const access = useQuery({ queryKey: ["redraw-fastai", "access"], queryFn: ({ signal }) => getRedrawAccess(signal), staleTime: 60_000, enabled: Boolean(user) });
    return user && access.data?.enabled ? REDRAW_NAV_ITEMS : NO_ITEMS;
}

const REDRAW_NAV_ITEMS = [REDRAW_NAV_ITEM];
const NO_ITEMS: typeof REDRAW_NAV_ITEMS = [];

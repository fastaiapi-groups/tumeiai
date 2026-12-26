// fastai：各功能页上的「视频教程」入口。新标签页打开，不打断正在填的内容；独立品牌域名不显示平台教程。
import { CirclePlay } from "lucide-react";

import { useCustomSiteBrand } from "@/lib/site-brand-fastai";
import { cn } from "@/lib/utils";
import type { FastaiTutorialSlug } from "@/pages/fastai-tutorials/fastai-tutorials";

import "./fastai-tutorial-link.css";

export function FastaiTutorialLink({ slug, className }: { slug: FastaiTutorialSlug; className?: string }) {
    if (useCustomSiteBrand()) return null;
    return (
        <a className={cn("fastai-tutorial-link", className)} href={`/tutorials/${slug}`} target="_blank" rel="noreferrer">
            <CirclePlay aria-hidden />
            视频教程
        </a>
    );
}

const TUTORIAL_NAV_ITEMS = [{ id: "tutorials", title: "视频教程", collapsedTitle: "教程", icon: CirclePlay, to: "/tutorials" }];
const NO_ITEMS: typeof TUTORIAL_NAV_ITEMS = [];

/** 侧栏「视频教程」入口。 */
export function useFastaiTutorialNav() {
    return useCustomSiteBrand() ? NO_ITEMS : TUTORIAL_NAV_ITEMS;
}

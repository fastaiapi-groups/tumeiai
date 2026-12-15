// fastai：读取游客可见的站点公开信息（联系方式、政策正文、支付宝单笔上限）。
import { useEffect, useState } from "react";

import { loadFastaiSiteInfo } from "@/lib/site-info-fastai";
import type { FastaiPublicSiteInfo } from "@/services/api/site-info-fastai";

export function useFastaiSiteInfo() {
    const [info, setInfo] = useState<FastaiPublicSiteInfo | null>(null);
    const [error, setError] = useState("");
    useEffect(() => {
        let cancelled = false;
        loadFastaiSiteInfo()
            .then((next) => {
                if (!cancelled) setInfo(next);
            })
            .catch((reason) => {
                if (!cancelled) setError(reason instanceof Error ? reason.message : "站点信息加载失败");
            });
        return () => {
            cancelled = true;
        };
    }, []);
    return { info, error };
}

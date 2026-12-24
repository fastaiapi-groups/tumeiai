// fastai: 列表里的视频滚到附近才开始加载。一页几十个视频同时取，慢网下会把同一条连接占满，页面其他请求都跟着超时。
import { useEffect, useState, type RefObject } from "react";

const NEAR_MARGIN = "200px";

/** 元素第一次接近可视区后一直返回 true；没有 IntersectionObserver 的环境直接加载。 */
export function useNearViewport(ref: RefObject<Element | null>, enabled = true) {
    const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
    useEffect(() => {
        const element = ref.current;
        if (near || !enabled || !element) return;
        const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setNear(true), { rootMargin: NEAR_MARGIN });
        observer.observe(element);
        return () => observer.disconnect();
    }, [enabled, near, ref]);
    return near;
}

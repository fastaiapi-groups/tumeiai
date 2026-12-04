import { useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";

/**
 * tumeiai: 视频复刻。左侧菜单和顶栏沿用工作台，内容区嵌入短剧解析（drama.tumeiai.com，drama-pipeline）。
 *
 * - 先经后端入口 /api/auth/fastai/drama：把登录会话补写到共享域名再跳过去，嵌入的页面不用另外登录。
 * - 嵌入的页面每次打开都发 dramapack:location，这里把地址栏同步成 /remake/<它的路径>，刷新或分享链接时回到同一页。
 * - 深浅色：首次打开带在地址里（tm_theme），之后切换时发 tumeiai:theme 过去。
 */
export default function RemakePage() {
    const { t } = useTranslation();
    const location = useLocation();
    const navigate = useNavigate();
    const frameRef = useRef<HTMLIFrameElement>(null);

    // 只在进入页面时决定 iframe 地址；之后嵌入页里的跳转只同步地址栏，不重载 iframe。
    const src = useMemo(() => {
        const rest = location.pathname.replace(/^\/remake/, "") || "/";
        const params = new URLSearchParams(location.search);
        params.set("tm_theme", currentTheme());
        return `/api/auth/fastai/drama?path=${encodeURIComponent(`${rest}?${params.toString()}`)}`;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const onMessage = (event: MessageEvent) => {
            const frame = frameRef.current;
            if (!frame || event.source !== frame.contentWindow) return;
            const data = event.data as { type?: string; path?: string } | null;
            if (data?.type === "dramapack:location" && typeof data.path === "string" && data.path.startsWith("/") && !data.path.startsWith("//")) {
                const url = new URL(data.path, window.location.origin);
                url.searchParams.delete("tm_theme");
                const next = `/remake${url.pathname === "/" ? "" : url.pathname}${url.search}`;
                if (next !== window.location.pathname + window.location.search) navigate(next, { replace: true });
                postTheme(frame);
            }
        };
        window.addEventListener("message", onMessage);
        const observer = new MutationObserver(() => frameRef.current && postTheme(frameRef.current));
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        return () => {
            window.removeEventListener("message", onMessage);
            observer.disconnect();
        };
    }, [navigate]);

    return <iframe ref={frameRef} src={src} title={t("shell.account.dramaAnalysis")} className="block h-full w-full border-0 bg-background" allow="fullscreen; clipboard-write" />;
}

function currentTheme() {
    return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function postTheme(frame: HTMLIFrameElement) {
    // 只传深浅色，不含任何敏感信息。
    frame.contentWindow?.postMessage({ type: "tumeiai:theme", theme: currentTheme() }, "*");
}

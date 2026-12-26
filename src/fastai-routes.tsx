import { lazy, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

import { lazyAdminPage } from "@/pages/admin/admin-page-loader";
import { useAppearanceStore } from "@/stores/use-appearance-store";

/** fastai：服务整合页面（合作伙伴中心、后台合作伙伴与客户端发布、官网与帮助）。router.tsx 只保留路由挂接行。 */
export const FastaiPartnerPage = lazy(() => import("@/pages/fastai-partner/fastai-partner-page"));
export const FastaiAdminPartnersPage = lazyAdminPage(() => import("@/pages/admin/fastai-partners/fastai-partners-page"));
export const FastaiAdminClientReleasesPage = lazyAdminPage(() => import("@/pages/admin/fastai-client-releases/fastai-client-releases-page"));
export const FastaiSiteLandingPage = lazy(() => import("@/pages/fastai-site/fastai-site-home-page"));
export const FastaiSiteDownloadsPage = lazy(() => import("@/pages/fastai-site/fastai-site-downloads-page"));
/** 官网旧地址（/site、/site/downloads）跳到新地址，保留 ?product= / ?agent= 与锚点，已发出的代理链接继续可用。 */
export function FastaiSiteMovedRedirect({ to }: { to: string }) {
    const { search, hash } = useLocation();
    return <Navigate to={`${to}${search}${hash}`} replace />;
}
export const FastaiHelpIndexPage = lazy(() => import("@/pages/fastai-help/fastai-help-pages").then((module) => ({ default: module.FastaiHelpIndexPage })));
export const FastaiHelpArticlePage = lazy(() => import("@/pages/fastai-help/fastai-help-pages").then((module) => ({ default: module.FastaiHelpArticlePage })));
export const FastaiTutorialsIndexPage = lazy(() => import("@/pages/fastai-tutorials/fastai-tutorials-pages").then((module) => ({ default: module.FastaiTutorialsIndexPage })));
export const FastaiTutorialPage = lazy(() => import("@/pages/fastai-tutorials/fastai-tutorials-pages").then((module) => ({ default: module.FastaiTutorialPage })));
export const FastaiManjuBatchPage = lazy(() => import("@/pages/manju-batch/fastai-manju-batch-page")); // 批量转绘
export const FastaiRedrawPage = lazy(() => import("@/pages/redraw/fastai-redraw-page")); // 转绘引擎（测试）
export const FastaiRedrawWorkbenchPage = lazy(() => import("@/pages/redraw/fastai-redraw-workbench-page")); // 转绘引擎工作台
export const FastaiVideoUpscalePage = lazy(() => import("@/pages/video-upscale/fastai-video-upscale-page")); // 视频高清放大
/** 平台自营页面（官网、下载、帮助、合作伙伴、推广）在独立品牌域名上不提供，直接回首页；外观没解析完先不渲染，避免闪出平台内容。 */
export function PlatformOnly({ children }: { children: ReactNode }) {
    const resolved = useAppearanceStore((state) => state.resolved);
    const customBrand = useAppearanceStore((state) => Boolean(state.appearance.customBrand));
    if (customBrand) return <Navigate to="/" replace />;
    return resolved ? children : null;
}

import { lazy } from "react";

/** 扩展页面：订阅套餐、后台订阅管理、邮件推广。集中在这里懒加载，router.tsx 只保留路由挂接行。 */
export const TumeiaiSubscriptionPage = lazy(() => import("@/pages/subscription/subscription-page"));
export const TumeiaiAdminSubscriptionsPage = lazy(() => import("@/pages/admin/subscriptions/subscriptions-page"));
export const TumeiaiAdminPromotionsPage = lazy(() => import("@/pages/admin/promotions/promotions-page"));
export const TumeiaiRemakePage = lazy(() => import("@/pages/remake/remake-page")); // 视频复刻（drama 子服务的原生页面）
export const TumeiaiAudioStudioPage = lazy(() => import("@/pages/audio-studio/audio-studio-page")); // 音频工作室

// fastai: 游客可访问的公开页面（价格、用户服务协议、隐私政策、退款与售后）
export const FastaiPricingPage = lazy(() => import("@/pages/public-site/pricing-page"));
export const FastaiLegalPage = lazy(() => import("@/pages/public-site/legal-page"));

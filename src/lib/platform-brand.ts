// fastai: 对外品牌统一为中文全称；英文标识 TumeiAI 只作 logo 旁的副标识
export const PLATFORM_BRAND_ZH = "图灵在线AI设计平台";
export const PLATFORM_BRAND_EN = "TumeiAI";

export function platformBranding(_locale?: string) {
    return {
        brandName: PLATFORM_BRAND_ZH,
        seoTitle: `${PLATFORM_BRAND_ZH} | AI图片、视频与在线设计创作`,
        seoDescription: `${PLATFORM_BRAND_ZH}：在线 AI 设计与创作平台，提供 AI 图片生成、视频生成、文案构思与分镜画布。`,
        footerCopyright: `© ${new Date().getFullYear()} ${PLATFORM_BRAND_ZH} 版权所有`,
    };
}

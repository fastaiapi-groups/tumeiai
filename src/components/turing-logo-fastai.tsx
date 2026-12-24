import { memo, type SVGProps } from "react";

/**
 * fastai: 平台自研型号（tuling-*）的图标。图形同 public/logo.svg；原图有近白色线条，加深色底后明暗主题都能看清。
 * 必须用 memo 包装：ModelLogo 把组件存进 state，普通函数会被 setState 当成更新函数执行。
 */
export const TuringLogo = memo(function TuringLogo({ size = 18, ...props }: SVGProps<SVGSVGElement> & { size?: number | string }) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 64 64" fill="none" {...props}>
            <title>图灵AI</title>
            <rect width="64" height="64" rx="15" fill="#15181E" />
            <g transform="translate(32 32) scale(1.05) translate(-32 -33)">
                <path d="M16 48 32 15 48 48M23 35h18" stroke="#2DD4BF" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="m16 48 16-7 16 7M32 15v10" stroke="#F8FAFC" strokeWidth="2" strokeLinecap="round" />
                <circle cx="32" cy="15" r="4" fill="#F8FAFC" />
                <circle cx="23" cy="35" r="4" fill="#F8FAFC" />
                <circle cx="41" cy="35" r="4" fill="#F8FAFC" />
                <circle cx="32" cy="41" r="3" fill="#2DD4BF" />
                <circle cx="16" cy="48" r="4" fill="#2DD4BF" />
                <circle cx="48" cy="48" r="4" fill="#2DD4BF" />
            </g>
        </svg>
    );
});

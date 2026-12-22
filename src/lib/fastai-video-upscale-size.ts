// 放大后的宽高：与后端 fastaiUpscaleOutput、Wrapper 一致，奇数或小数时取不超过它的最近偶数
// （854x480 放大 1.5 倍得 1280x720）。放大后不足 2 像素时返回 null。
export function fastaiUpscaleOutputSize(width: number, height: number, scale: number): { width: number; height: number } | null {
    const outWidth = Math.floor((width * scale) / 2) * 2;
    const outHeight = Math.floor((height * scale) / 2) * 2;
    if (!(outWidth >= 2 && outHeight >= 2)) return null;
    return { width: outWidth, height: outHeight };
}

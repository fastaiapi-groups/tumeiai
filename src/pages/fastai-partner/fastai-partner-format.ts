// fastai：合作伙伴中心与客户端发布页面共用的展示格式。
export function formatFastaiDate(value: number | string | null | undefined, withTime = false) {
    if (value === null || value === undefined || value === "") return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return withTime ? date.toLocaleString("zh-CN", { hour12: false }) : date.toLocaleDateString("zh-CN");
}

export function fastaiErrorText(error: unknown, fallback: string) {
    return error instanceof Error && error.message ? error.message : fallback;
}

export async function copyFastaiText(value: string) {
    await navigator.clipboard.writeText(value);
}

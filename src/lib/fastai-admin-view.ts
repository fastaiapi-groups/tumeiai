// fastai: 管理员代看——管理员在转绘、批量转绘、短剧里以项目所属账号的身份查看和操作。
// 这里只记"正在看谁"，权限由后端校验（internal/app/admin_view_fastai.go）。
// 记在 sessionStorage：只在当前标签页生效，关掉标签页就退出。
import { create } from "zustand";

export type AdminViewTarget = { adminId: string; userId: string; name: string };

const STORAGE_KEY = "fastai-admin-view";
export const ADMIN_VIEW_HEADER = "X-Fastai-View-User";

function stored(): AdminViewTarget | null {
    try {
        const value = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null") as AdminViewTarget | null;
        return value?.adminId && value.userId ? value : null;
    } catch {
        return null;
    }
}

export const useAdminViewStore = create<{ target: AdminViewTarget | null }>(() => ({ target: stored() }));

export function setAdminViewTarget(target: AdminViewTarget | null) {
    try {
        if (target) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(target));
        else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
        // 存不进去时只在本次页面内生效。
    }
    useAdminViewStore.setState({ target });
}

/** 请求头里要带的代看账号；登录账号已经不是发起代看的管理员时不带。 */
export function adminViewUserFor(currentUserId: string) {
    const target = useAdminViewStore.getState().target;
    return target && target.adminId === currentUserId ? target.userId : "";
}

export function joinUrlQuery(url: string, query: string) {
    return `${url}${url.includes("?") ? "&" : "?"}${query}`;
}

/** 图片、视频标签和表单带不了请求头，代看时把账号放进本站素材地址的查询参数。 */
export function withAdminView(url: string) {
    const target = useAdminViewStore.getState().target;
    if (!target || !url) return url;
    return joinUrlQuery(url, `viewUser=${encodeURIComponent(target.userId)}`);
}

/** 代看只在这三个模块的页面里有效，离开就退出。 */
export function isAdminViewPath(pathname: string) {
    return /^\/(?:redraw|manju-batch|projects)(?:\/|$)/.test(pathname);
}

/** 进入或退出代看后，这些模块的缓存属于另一个账号，需要重新读取。 */
export function isAdminViewQueryKey(key: readonly unknown[]) {
    return typeof key[0] === "string" && /^(?:redraw|manju|drama|project-asset|skills)/.test(key[0]);
}

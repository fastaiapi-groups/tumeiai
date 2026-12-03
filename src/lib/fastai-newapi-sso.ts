// fastai: 与 new-api 互相免登录。
// new-api 登录后会在主域写入 tumei_sso_na=1；影策恢复会话发现自己未登录时整页跳转去 new-api 换票据。
// 主动退出后写入 tumei_sso_off=1，此时不再自动登录；同一标签页只尝试一次，避免两站来回跳转。
import { newApiSsoStartURL } from "@/services/api/fastai-newapi-auth";

const newApiHintCookie = "tumei_sso_na";
const loggedOutCookie = "tumei_sso_off";
const attemptKey = "fastai-newapi-sso-attempted";

function hasCookie(name: string) {
    return document.cookie.split(";").some((part) => {
        const [key, value] = part.trim().split("=");
        return key === name && Boolean(value);
    });
}

/** 返回 true 表示已开始跳转，调用方保持加载状态即可。 */
export function fastaiStartNewApiSso(): boolean {
    if (typeof window === "undefined" || !hasCookie(newApiHintCookie) || hasCookie(loggedOutCookie)) return false;
    try {
        if (window.sessionStorage.getItem(attemptKey)) return false;
        window.sessionStorage.setItem(attemptKey, "1");
    } catch {
        return false;
    }
    const { pathname, search, hash } = window.location;
    window.location.assign(newApiSsoStartURL(`${pathname}${search}${hash}`));
    return true;
}

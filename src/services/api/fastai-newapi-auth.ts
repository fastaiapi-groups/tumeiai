// fastai: 账号统一到 new-api 后的两步验证登录与互相免登录入口。
import type { LocalUser } from "@/services/api/auth";
import { invalidateAuthSessionCache } from "@/services/api/auth";
import { ApiError, apiBaseURL, http } from "@/services/api/request";

/** 密码正确但 new-api 账号开了两步验证时，登录接口返回的挑战。 */
export type FastaiTwoFactorChallenge = { newapiUserId: number; flowToken: string };

export function readFastaiTwoFactorChallenge(error: unknown): FastaiTwoFactorChallenge | null {
    if (!(error instanceof ApiError) || error.reason !== "two_factor_required") return null;
    const newapiUserId = Number(error.details?.newapiUserId);
    const flowToken = typeof error.details?.flowToken === "string" ? error.details.flowToken : "";
    return newapiUserId > 0 && flowToken ? { newapiUserId, flowToken } : null;
}

export async function loginWithTwoFactor(challenge: FastaiTwoFactorChallenge, code: string) {
    const result = await http.post<{ user: LocalUser }>("/auth/login/2fa", { ...challenge, code: code.trim() }, { session: "public" });
    invalidateAuthSessionCache();
    return result;
}

export function newApiSsoStartURL(next: string) {
    return `${apiBaseURL.replace(/\/$/, "")}/auth/newapi/sso/start?${new URLSearchParams({ next })}`;
}

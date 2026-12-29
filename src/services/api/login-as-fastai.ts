// fastai: 管理员以客户身份登录（后端 internal/handler/login_as_fastai.go）。
import { http } from "@/services/api/request";

export function startLoginAs(userId: string, reason: string) {
    return http.post<{ expiresAt: string }>(`/admin/users/${encodeURIComponent(userId)}/login-as`, { reason });
}

export function exitLoginAs() {
    return http.post<{ ok: boolean; restored: boolean }>("/auth/login-as/exit");
}

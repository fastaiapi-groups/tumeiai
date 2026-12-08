// fastai: 管理员查看、修改用户的邀请人，后端见 backend/internal/app/referral_inviter_fastai.go。
import { http } from "./request";

export interface AdminReferralInviter {
    inviterUserId: string;
    username: string;
    displayName: string;
}

export const referralInviterApi = {
    get(userId: string) {
        return http.get<{ inviter: AdminReferralInviter }>(`/admin/users/${encodeURIComponent(userId)}/referral-inviter`);
    },
    /** inviterUserId 为空字符串表示清除邀请人。 */
    set(userId: string, inviterUserId: string) {
        return http.put<{ inviter: AdminReferralInviter }>(`/admin/users/${encodeURIComponent(userId)}/referral-inviter`, { inviterUserId });
    },
};

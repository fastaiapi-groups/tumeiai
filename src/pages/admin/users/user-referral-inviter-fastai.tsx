// fastai: 编辑用户弹窗里的「邀请人」：搜索用户后直接关联，可清除，选中即保存。
import { App, Form } from "antd";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";

import { Select } from "@/components/ui/base/select";
import { referralInviterApi, type AdminReferralInviter } from "@/services/api/referral-inviter-fastai";
import { useAdminUserOptions } from "../components/use-admin-user-options";

function inviterLabel(inviter: AdminReferralInviter) {
    if (inviter.displayName) return `${inviter.displayName}（${inviter.username}）`;
    return inviter.username || inviter.inviterUserId;
}

export function UserReferralInviterField({ userId }: { userId: string }) {
    const { message } = App.useApp();
    const [inviter, setInviter] = useState<AdminReferralInviter | null>(null);
    const [saving, setSaving] = useState(false);
    const users = useAdminUserOptions(inviter?.inviterUserId || undefined);

    useEffect(() => {
        let cancelled = false;
        setInviter(null);
        referralInviterApi
            .get(userId)
            .then((result) => {
                if (!cancelled) setInviter(result.inviter);
            })
            .catch((error) => {
                if (!cancelled) message.error(error instanceof Error ? error.message : "读取邀请人失败");
            });
        return () => {
            cancelled = true;
        };
    }, [message, userId]);

    const change = async (value: string | undefined) => {
        setSaving(true);
        try {
            const result = await referralInviterApi.set(userId, value ?? "");
            setInviter(result.inviter);
            message.success(result.inviter.inviterUserId ? "邀请人已更新" : "已清除邀请人");
        } catch (error) {
            message.error(error instanceof Error ? error.message : "修改邀请人失败");
        } finally {
            setSaving(false);
        }
    };

    const options = users.options.filter((option) => option.value !== userId);
    if (inviter?.inviterUserId && !options.some((option) => option.value === inviter.inviterUserId)) {
        options.unshift({ value: inviter.inviterUserId, label: inviterLabel(inviter) });
    }

    return (
        <Form.Item className="is-wide" label="邀请人" extra="选中即保存。只影响以后的推广返佣归属，已发的返佣不变。">
            <Select
                allowClear
                showSearch
                filterOption={false}
                ariaLabel="邀请人"
                placeholder="无邀请人，输入用户名或邮箱搜索"
                suffixIcon={<Search className="size-4" aria-hidden="true" />}
                loading={users.searching || inviter === null}
                disabled={saving || inviter === null}
                value={inviter?.inviterUserId || undefined}
                onSearch={users.onSearch}
                onChange={(value) => void change(value as string | undefined)}
                options={options}
            />
        </Form.Item>
    );
}

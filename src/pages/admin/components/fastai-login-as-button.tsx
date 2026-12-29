// fastai: 后台用户详情里的「以客户身份登录」。
// 切换账号后整页重新加载，管理员和客户的页面数据不会混在一起。
import { App, Button, Input } from "antd";
import { LogIn } from "lucide-react";
import { useState } from "react";

import { AdminModal } from "@/pages/admin/ui/overlays";
import { startLoginAs } from "@/services/api/login-as-fastai";

export function FastaiLoginAsButton({ userId, username }: { userId: string; username: string }) {
    const { message } = App.useApp();
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const ready = reason.trim().length >= 2;

    const submit = async () => {
        if (!ready || submitting) return;
        setSubmitting(true);
        try {
            await startLoginAs(userId, reason.trim());
            window.location.assign("/");
        } catch (error) {
            message.error(error instanceof Error ? error.message : "登录客户账号失败");
            setSubmitting(false);
        }
    };

    return (
        <>
            <Button size="small" icon={<LogIn size={14} />} onClick={() => setOpen(true)}>
                以客户身份登录
            </Button>
            <AdminModal
                title={`以 @${username} 的身份登录`}
                open={open}
                onCancel={() => setOpen(false)}
                onOk={() => void submit()}
                okText="登录"
                cancelText="取消"
                confirmLoading={submitting}
                okButtonProps={{ disabled: !ready }}
                afterClose={() => setReason("")}
            >
                <div className="space-y-3">
                    <p>客户不会被退出登录。你的操作和费用记在客户账号，后台会记录是你操作的。1 小时后自动结束。</p>
                    <p>不能改密码、充值付款、兑换卡密、绑定设备或管理团队。</p>
                    <Input value={reason} maxLength={200} aria-label="登录原因" placeholder="登录原因，例如：客户授权重新生成失败作品" onChange={(event) => setReason(event.target.value)} onPressEnter={() => void submit()} />
                </div>
            </AdminModal>
        </>
    );
}

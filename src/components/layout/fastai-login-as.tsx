// fastai: 管理员以客户身份登录后，固定在页面顶部的提示条。入口在后台用户详情（pages/admin/components/fastai-login-as-button.tsx）。
import { App, Button } from "antd";
import { useEffect, useState } from "react";

import { exitLoginAs } from "@/services/api/login-as-fastai";
import { useLoginAsStore } from "@/stores/use-login-as-store-fastai";
import { useUserStore } from "@/stores/use-user-store";

import "./fastai-admin-view.css";

/** 代登录提示条：所有登录页面都显示，到期后刷新页面回到管理员账号。 */
export function FastaiLoginAsBar() {
    const { message } = App.useApp();
    const user = useUserStore((state) => state.user);
    const info = useLoginAsStore((state) => state.info);
    const [leaving, setLeaving] = useState(false);
    useEffect(() => {
        if (!info) return;
        const timer = window.setTimeout(() => window.location.reload(), Math.max(1000, new Date(info.expiresAt).getTime() - Date.now() + 1000));
        return () => window.clearTimeout(timer);
    }, [info]);
    if (!info || !user) return null;

    const leave = async () => {
        setLeaving(true);
        try {
            const { restored } = await exitLoginAs();
            window.location.assign(restored ? "/admin/users" : "/login");
        } catch (error) {
            message.error(error instanceof Error ? error.message : "退出客户账号失败");
            setLeaving(false);
        }
    };

    return (
        <div className="fastai-admin-view-bar fastai-login-as-bar" role="status">
            <span>
                正以客户 <strong>{user.displayName || user.username}</strong> 的身份登录
            </span>
            <span className="hint">费用记在客户账号，{new Date(info.expiresAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })} 自动结束</span>
            <Button size="small" type="primary" loading={leaving} onClick={() => void leave()}>
                返回管理员
            </Button>
        </div>
    );
}

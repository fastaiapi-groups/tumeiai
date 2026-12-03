// fastai: new-api 账号开了两步验证时，密码登录后的验证码步骤。
import { type FormEvent, useEffect, useRef, useState } from "react";
import { App, Button, Input, type InputRef } from "antd";
import { ShieldCheck } from "lucide-react";

import { type FastaiTwoFactorChallenge, loginWithTwoFactor } from "@/services/api/fastai-newapi-auth";
import { AuthNotice } from "./auth-form-parts";

type Props = {
    challenge: FastaiTwoFactorChallenge;
    /** 验证通过、会话 Cookie 已写入后调用，由登录表单完成会话恢复。 */
    onVerified: () => Promise<void>;
    onBack: () => void;
};

export function FastaiTwoFactorStep({ challenge, onVerified, onBack }: Props) {
    const { message } = App.useApp();
    const [code, setCode] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const inputRef = useRef<InputRef>(null);

    useEffect(() => {
        inputRef.current?.focus();
    }, []);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        try {
            await loginWithTwoFactor(challenge, code);
            await onVerified();
        } catch (error) {
            setCode("");
            message.error(error instanceof Error ? error.message : "验证失败，请重试");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <form onSubmit={submit} className="auth-form">
            <AuthNotice icon={<ShieldCheck className="size-3.5" />} tone="blue">
                该账号已开启两步验证，请输入身份验证器中的 6 位验证码，或一个备用码。
            </AuthNotice>
            <div className="auth-form-fields">
                <Input ref={inputRef} size="large" value={code} onChange={(event) => setCode(event.target.value)} aria-label="两步验证码" placeholder="验证码" autoComplete="one-time-code" inputMode="text" maxLength={32} required />
            </div>
            <Button type="primary" htmlType="submit" size="large" block loading={submitting} disabled={submitting || !code.trim()}>
                验证并登录
            </Button>
            <Button size="large" block disabled={submitting} onClick={onBack}>
                返回登录
            </Button>
        </form>
    );
}

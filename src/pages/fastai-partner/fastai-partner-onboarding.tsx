// fastai：尚未成为合作伙伴时的两个入口——申请（可带邀请码）与绑定原商户账号。
import { useQuery } from "@tanstack/react-query";
import { App, Button, Form, Input } from "antd";
import { useState } from "react";

import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { applyPartner, bindLegacyPartner, getPartnerShop } from "@/services/api/fastai-partner";

import { fastaiErrorText } from "./fastai-partner-format";

export function FastaiPartnerApplyCard({ inviteCode, onDone, title = "申请成为合作伙伴" }: { inviteCode: string; onDone: () => void; title?: string }) {
    const { message } = App.useApp();
    const [form] = Form.useForm<{ displayName: string; inviteCode: string }>();
    const [submitting, setSubmitting] = useState(false);
    const code = Form.useWatch("inviteCode", form) ?? inviteCode;
    const trimmed = useDebouncedValue(code.trim(), 400);
    const inviter = useQuery({ queryKey: ["fastai-partner", "shop", trimmed], queryFn: () => getPartnerShop(trimmed), enabled: Boolean(trimmed), retry: false });

    const submit = async (values: { displayName: string; inviteCode: string }) => {
        setSubmitting(true);
        try {
            await applyPartner({ displayName: values.displayName.trim(), inviteCode: values.inviteCode?.trim() || undefined });
            message.success("申请已提交，等待平台审核");
            onDone();
        } catch (error) {
            message.error(fastaiErrorText(error, "提交失败"));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <section className="fastai-partner-card" aria-label={title}>
            <h2>{title}</h2>
            <p>不填邀请码即申请成为商户；填写邀请码则申请成为该合作伙伴的下级代理。提交后由平台审核。</p>
            <Form form={form} layout="vertical" initialValues={{ displayName: "", inviteCode }} onFinish={(values) => void submit(values)} requiredMark={false}>
                <Form.Item name="displayName" label="合作伙伴名称" rules={[{ required: true, whitespace: true, message: "请填写名称" }]}>
                    <Input maxLength={64} placeholder="店铺或团队名称" />
                </Form.Item>
                <Form.Item
                    name="inviteCode"
                    label="邀请码（可选）"
                    extra={trimmed ? (inviter.data ? `邀请人：${inviter.data.displayName}` : inviter.isError ? "邀请码无效，请核对链接" : inviter.isFetching ? "正在核对邀请码…" : null) : null}
                    validateStatus={trimmed && inviter.isError ? "error" : undefined}
                >
                    <Input maxLength={64} placeholder="没有可以留空" />
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={submitting} disabled={Boolean(trimmed) && inviter.isError}>
                    提交申请
                </Button>
            </Form>
        </section>
    );
}

export function FastaiPartnerBindLegacyCard({ onDone }: { onDone: () => void }) {
    const { message } = App.useApp();
    const [submitting, setSubmitting] = useState(false);
    const submit = async (values: { username: string; password: string }) => {
        setSubmitting(true);
        try {
            await bindLegacyPartner({ username: values.username.trim(), password: values.password });
            message.success("已绑定原商户账号");
            onDone();
        } catch (error) {
            message.error(fastaiErrorText(error, "绑定失败，请核对用户名和密码"));
        } finally {
            setSubmitting(false);
        }
    };
    return (
        <section className="fastai-partner-card" aria-label="绑定原商户账号">
            <h2>绑定原商户账号</h2>
            <p>曾在官网商户中心开通过商户或代理账号？用原用户名和密码验证一次，即可把原有卡密、下级代理绑定到当前账号。</p>
            <Form layout="vertical" onFinish={(values) => void submit(values)} requiredMark={false} autoComplete="off">
                <Form.Item name="username" label="原用户名" rules={[{ required: true, whitespace: true, message: "请填写原用户名" }]}>
                    <Input maxLength={64} autoComplete="off" />
                </Form.Item>
                <Form.Item name="password" label="原密码" rules={[{ required: true, message: "请填写原密码" }]}>
                    <Input.Password maxLength={128} autoComplete="off" />
                </Form.Item>
                <Button htmlType="submit" loading={submitting}>
                    验证并绑定
                </Button>
            </Form>
        </section>
    );
}

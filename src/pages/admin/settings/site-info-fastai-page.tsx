// fastai：后台「站点公开信息」——游客页的联系方式、隐私政策、退款与售后说明、支付宝单笔上限。
import { App, Button, Input, InputNumber, Skeleton } from "antd";
import { CreditCard, FileText, Mail, Save } from "lucide-react";
import { useEffect, useState } from "react";

import { resetFastaiSiteInfoCache } from "@/lib/site-info-fastai";
import { getAdminFastaiSiteInfo, updateAdminFastaiSiteInfo, type FastaiSitePublicInfoSetting } from "@/services/api/site-info-fastai";

import { AdminPageFrame } from "../components/admin-shell";
import { SettingsSectionCard } from "../components/admin-ui";

const EMPTY: FastaiSitePublicInfoSetting = { contactEmail: "", contactNote: "", privacyPolicyTitle: "", privacyPolicyContent: "", refundPolicyContent: "", alipaySingleLimitFen: 5000 };

export default function SiteInfoFastaiPage() {
    const { message } = App.useApp();
    const [form, setForm] = useState<FastaiSitePublicInfoSetting>(EMPTY);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        getAdminFastaiSiteInfo()
            .then((result) => setForm({ ...EMPTY, ...result.setting }))
            .catch((reason) => setError(reason instanceof Error ? reason.message : "读取失败"))
            .finally(() => setLoading(false));
    }, []);

    const patch = (next: Partial<FastaiSitePublicInfoSetting>) => setForm((current) => ({ ...current, ...next }));

    const save = async () => {
        setSaving(true);
        try {
            const result = await updateAdminFastaiSiteInfo(form);
            setForm({ ...EMPTY, ...result.setting });
            resetFastaiSiteInfoCache();
            message.success("站点公开信息已保存");
        } catch (reason) {
            message.error(reason instanceof Error ? reason.message : "保存失败");
        } finally {
            setSaving(false);
        }
    };

    const actions = (
        <Button type="primary" icon={<Save className="size-4" />} loading={saving} disabled={loading || Boolean(error)} onClick={() => void save()}>
            保存
        </Button>
    );

    return (
        <AdminPageFrame title="站点公开信息" description="游客可见的联系方式、隐私政策、退款与售后说明，以及支付宝单笔上限。用户服务协议在「登录与注册」里维护。" actions={actions} scroll>
            {loading ? (
                <Skeleton active paragraph={{ rows: 8 }} />
            ) : error ? (
                <p role="alert">{error}</p>
            ) : (
                <div className="admin-settings-stack">
                    <SettingsSectionCard icon={<Mail className="size-4" />} title="联系方式" description="显示在游客页底部；都留空时不显示。">
                        <label className="grid gap-1">
                            <span>客服邮箱</span>
                            <Input value={form.contactEmail} maxLength={120} placeholder="例如 support@example.com" onChange={(event) => patch({ contactEmail: event.target.value })} />
                        </label>
                        <label className="mt-3 grid gap-1">
                            <span>联系方式说明</span>
                            <Input value={form.contactNote} maxLength={500} placeholder="例如 工作日 9:00–18:00 回复，登录后也可在「设置 → 反馈」联系客服" onChange={(event) => patch({ contactNote: event.target.value })} />
                        </label>
                    </SettingsSectionCard>
                    <SettingsSectionCard icon={<CreditCard className="size-4" />} title="支付宝单笔上限" description="超过上限的套餐不提供支付宝，下单时也会拦截。填 0 表示不限，提额后改这里即可。">
                        <InputNumber min={0} max={1_000_000} precision={2} addonAfter="元" value={form.alipaySingleLimitFen / 100} onChange={(value) => patch({ alipaySingleLimitFen: Math.round(Number(value || 0) * 100) })} />
                    </SettingsSectionCard>
                    <SettingsSectionCard icon={<FileText className="size-4" />} title="隐私政策" description="纯文本，空行分段，「一、」开头的行作为小标题。留空时使用内置模板（按当前品牌名生成）。" layout="stacked">
                        <Input value={form.privacyPolicyTitle} maxLength={80} placeholder="标题，留空为「品牌名 + 隐私政策」" onChange={(event) => patch({ privacyPolicyTitle: event.target.value })} />
                        <Input.TextArea
                            className="mt-3"
                            value={form.privacyPolicyContent}
                            autoSize={{ minRows: 8, maxRows: 24 }}
                            maxLength={20000}
                            placeholder="留空使用内置模板，可打开 /legal/privacy 查看"
                            onChange={(event) => patch({ privacyPolicyContent: event.target.value })}
                        />
                    </SettingsSectionCard>
                    <SettingsSectionCard icon={<FileText className="size-4" />} title="退款与售后说明" description="显示在价格页和 /legal/refund。留空时使用内置模板，请按实际售后规则修改。" layout="stacked">
                        <Input.TextArea
                            value={form.refundPolicyContent}
                            autoSize={{ minRows: 8, maxRows: 24 }}
                            maxLength={20000}
                            placeholder="留空使用内置模板，可打开 /legal/refund 查看"
                            onChange={(event) => patch({ refundPolicyContent: event.target.value })}
                        />
                    </SettingsSectionCard>
                </div>
            )}
        </AdminPageFrame>
    );
}

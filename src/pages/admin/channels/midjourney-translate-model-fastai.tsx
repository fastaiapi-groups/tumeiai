import { App, Button } from "antd";
import { Languages } from "lucide-react";
import { useMemo, useState } from "react";

import { Select } from "@/components/ui/base/select";
import { AdminModal } from "@/pages/admin/ui/overlays";
import { getFastaiMidjourneyTranslateModel, saveFastaiMidjourneyTranslateModel } from "@/services/api/midjourney-translate-fastai";
import type { AdminChannelModelListItem } from "@/services/api/wallet";

/** fastai: 设置 Midjourney 中文提示词转英文用的文本模型。 */
export function FastaiMidjourneyTranslateModelButton({ items }: { items: AdminChannelModelListItem[] }) {
    const { message } = App.useApp();
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [value, setValue] = useState("");

    const options = useMemo(() => {
        const names = Array.from(new Set(items.filter((item) => item.capability === "text" && item.enabled && item.channelEnabled).map((item) => item.modelKey))).sort((left, right) => left.localeCompare(right));
        // 已保存的型号可能已停用，仍要显示出来，不能让人误以为没设置。
        const missing = value && !names.includes(value) ? [{ label: `${value}（未启用）`, value }] : [];
        return [{ label: "不翻译", value: "" }, ...missing, ...names.map((name) => ({ label: name, value: name }))];
    }, [items, value]);

    const show = async () => {
        setLoading(true);
        try {
            setValue((await getFastaiMidjourneyTranslateModel()).model);
            setOpen(true);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "读取翻译模型失败");
        } finally {
            setLoading(false);
        }
    };

    const save = async () => {
        setSaving(true);
        try {
            const saved = await saveFastaiMidjourneyTranslateModel(value);
            message.success(saved.model ? `Midjourney 提示词翻译模型已设为 ${saved.model}` : "已关闭 Midjourney 提示词翻译");
            setOpen(false);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "保存翻译模型失败");
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <Button size="small" loading={loading} icon={<Languages className="size-3.5" />} onClick={() => void show()}>
                MJ 翻译模型
            </Button>
            <AdminModal
                open={open}
                title="Midjourney 提示词翻译模型"
                onCancel={() => setOpen(false)}
                footer={
                    <>
                        <Button onClick={() => setOpen(false)}>取消</Button>
                        <Button type="primary" loading={saving} onClick={() => void save()}>
                            保存
                        </Button>
                    </>
                }
            >
                <Select ariaLabel="Midjourney 提示词翻译模型" className="w-full" showSearch value={value} options={options} onChange={(next) => setValue(String(next ?? ""))} />
                <p className="mt-3 text-xs leading-5 text-foreground/50">
                    Midjourney 读不懂中文。用户用 Midjourney 出图时，含中文的提示词会先用这个模型译成英文再提交，写实题材自动补 --style raw。翻译费用按这个模型的价格向用户收取；翻译失败或用户积分不足时按原文提交。选「不翻译」即关闭。
                </p>
            </AdminModal>
        </>
    );
}

// fastai: 批量转绘——任务停在费用上限上时，调高上限并接着跑。
import { InputNumber } from "antd";
import { useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import type { ManjuBatchItem } from "@/services/api/manju-batch-fastai";

export function FastaiCostCapModal({ item, onClose, onSubmit }: { item: ManjuBatchItem; onClose: () => void; onSubmit: (yuan: number) => Promise<void> }) {
    const spent = item.spentMicrocredits / 1_000_000;
    const [cap, setCap] = useState<number | null>(Math.ceil(Math.max(item.settings.costCapYuan * 2, spent + 1)));
    const [saving, setSaving] = useState(false);
    const submit = async () => {
        if (!cap) return;
        setSaving(true);
        try {
            await onSubmit(cap);
        } catch {
            // 失败原因由页面统一提示，弹窗留着让用户改。
            setSaving(false);
        }
    };
    return (
        <AppModal open title={`调高「${item.title}」的费用上限`} okText="保存并继续" cancelText="取消" confirmLoading={saving} okButtonProps={{ disabled: !cap || cap <= spent }} onOk={() => void submit()} onCancel={onClose}>
            <p>
                已用 {spent.toFixed(2)} 元，当前上限 {item.settings.costCapYuan.toFixed(2)} 元。新上限只对这个任务生效。
            </p>
            <InputNumber aria-label="新的费用上限（元）" autoFocus min={0.01} max={100000} precision={2} value={cap} onChange={setCap} addonAfter="元" />
        </AppModal>
    );
}

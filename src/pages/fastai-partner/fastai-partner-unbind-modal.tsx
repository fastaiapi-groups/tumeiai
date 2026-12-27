// fastai：解绑卡密绑定的电脑。客户换电脑时解绑旧电脑，原卡密即可在新电脑上激活。
import { useQuery } from "@tanstack/react-query";
import { App, Checkbox, Spin } from "antd";
import { useEffect, useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { listPartnerCardDevices, unbindPartnerCardDevices, type LicenseCard } from "@/services/api/fastai-partner";

import { fastaiErrorText, formatFastaiDate } from "./fastai-partner-format";

export function FastaiUnbindDevicesModal({ card, onClose, onDone }: { card: LicenseCard | null; onClose: () => void; onDone: () => void }) {
    const { message } = App.useApp();
    const [selected, setSelected] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const cardId = card?.id ?? "";
    const devices = useQuery({ queryKey: ["fastai-partner", "card-devices", cardId], queryFn: () => listPartnerCardDevices(cardId), enabled: Boolean(cardId), gcTime: 0 });
    const items = devices.data;

    // 只绑了一台时直接选中；多台时由操作人选择，避免误解绑仍在使用的电脑。
    useEffect(() => setSelected(items?.length === 1 ? [items[0].deviceId] : []), [cardId, items]);

    const submit = async () => {
        setSubmitting(true);
        try {
            const { count } = await unbindPartnerCardDevices(cardId, selected);
            message.success(`已解绑 ${count} 台电脑，原卡密可在新电脑上激活`);
            onDone();
            onClose();
        } catch (error) {
            message.error(fastaiErrorText(error, "解绑失败"));
            onDone();
            void devices.refetch();
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AppModal title="解绑电脑" open={Boolean(card)} okText="解绑" cancelText="取消" confirmLoading={submitting} okButtonProps={{ danger: true, disabled: selected.length === 0 || devices.isFetching }} onCancel={onClose} onOk={() => void submit()}>
            <p className="fastai-partner-muted mb-3">{card?.code}</p>
            <p className="mb-3">解绑后旧电脑不能再使用，客户在新电脑上输入原卡密即可激活。有效期不变。</p>
            {devices.isPending ? <Spin size="small" /> : null}
            {devices.error ? <p role="alert">{fastaiErrorText(devices.error, "读取绑定的电脑失败")}</p> : null}
            {items?.length === 0 ? <p className="fastai-partner-muted">还没有绑定电脑</p> : null}
            <Checkbox.Group className="grid gap-2" aria-label="选择要解绑的电脑" value={selected} onChange={setSelected}>
                {(items ?? []).map((device, index) => (
                    <Checkbox key={device.deviceId} value={device.deviceId}>
                        <span title={device.deviceId}>
                            电脑 {index + 1}（尾号 {device.deviceId.slice(-6)}）
                        </span>
                        <span className="fastai-partner-muted block">
                            激活于 {formatFastaiDate(device.activatedAt, true)}，最近使用 {formatFastaiDate(device.lastSeen, true)}
                        </span>
                    </Checkbox>
                ))}
            </Checkbox.Group>
        </AppModal>
    );
}

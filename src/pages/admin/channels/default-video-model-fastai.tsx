import { App, Button } from "antd";
import { Star } from "lucide-react";
import { useMemo, useState } from "react";

import { Select } from "@/components/ui/base/select";
import { refreshSystemChannels } from "@/lib/user-session";
import { AdminModal } from "@/pages/admin/ui/overlays";
import { getFastaiDefaultVideoModel, saveFastaiDefaultVideoModel } from "@/services/api/default-video-model-fastai";
import type { AdminChannelModelListItem } from "@/services/api/wallet";

/** fastai: 设置默认视频模型。保存后所有用户下次打开页面时切换一次。 */
export function FastaiDefaultVideoModelButton({ items }: { items: AdminChannelModelListItem[] }) {
    const { message } = App.useApp();
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [value, setValue] = useState("");

    const options = useMemo(() => {
        const names = Array.from(new Set(items.filter((item) => item.capability === "video" && item.enabled && item.channelEnabled).map((item) => item.modelKey))).sort((left, right) => left.localeCompare(right));
        // 已保存的型号可能已停用，仍要显示出来，不能让人误以为没设置。
        const missing = value && !names.includes(value) ? [{ label: `${value}（未启用）`, value }] : [];
        return [{ label: "不指定", value: "" }, ...missing, ...names.map((name) => ({ label: name, value: name }))];
    }, [items, value]);

    const show = async () => {
        setLoading(true);
        try {
            setValue((await getFastaiDefaultVideoModel()).model);
            setOpen(true);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "读取默认视频模型失败");
        } finally {
            setLoading(false);
        }
    };

    const save = async () => {
        setSaving(true);
        try {
            const saved = await saveFastaiDefaultVideoModel(value);
            message.success(saved.model ? `默认视频模型已设为 ${saved.model}` : "已取消默认视频模型");
            setOpen(false);
            void refreshSystemChannels({ invalidate: true }).catch(() => {});
        } catch (error) {
            message.error(error instanceof Error ? error.message : "保存默认视频模型失败");
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <Button size="small" loading={loading} icon={<Star className="size-3.5" />} onClick={() => void show()}>
                默认视频模型
            </Button>
            <AdminModal
                open={open}
                title="默认视频模型"
                onCancel={() => setOpen(false)}
                footer={
                    <>
                        <Button onClick={() => setOpen(false)}>取消</Button>
                        <Button type="primary" loading={saving} onClick={() => void save()}>
                            保存并应用到所有用户
                        </Button>
                    </>
                }
            >
                <Select ariaLabel="默认视频模型" className="w-full" showSearch value={value} options={options} onChange={(next) => setValue(String(next ?? ""))} />
                <p className="mt-3 text-xs leading-5 text-foreground/50">
                    视频生成、创作和画布新建视频节点默认使用这个模型，它和所在分组排在选择器第一位，优先于目录排序和组内排序。保存后，每个用户（包括老用户）下次打开页面会切换一次，之后自己改选的会保留。
                </p>
            </AdminModal>
        </>
    );
}

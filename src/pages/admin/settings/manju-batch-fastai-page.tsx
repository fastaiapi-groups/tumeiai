// fastai：后台「批量转绘」——单账号同时运行的视频数上限（默认 200），并提示平台运行策略里会卡住并发的上限。
import { App, Button, Input, InputNumber, Radio, Skeleton } from "antd";
import { FlaskConical, Gauge, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";

import { getManjuBatchAdminSettings, updateManjuBatchAdminSettings, type ManjuBatchAdminSetting, type ManjuBatchAdminSettings } from "@/services/api/manju-batch-fastai";

import { AdminPageFrame } from "../components/admin-shell";
import { SettingsSectionCard } from "../components/admin-ui";

export default function ManjuBatchFastaiPage() {
    const { message } = App.useApp();
    const [data, setData] = useState<ManjuBatchAdminSettings | null>(null);
    const [limit, setLimit] = useState(200);
    const [scope, setScope] = useState<ManjuBatchAdminSetting["redrawScope"]>("admin");
    const [whitelist, setWhitelist] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        getManjuBatchAdminSettings(controller.signal)
            .then((result) => {
                setData(result);
                setLimit(result.setting.maxConcurrentPerUser);
                setScope(result.setting.redrawScope || "admin");
                setWhitelist((result.setting.redrawWhitelist ?? []).join("\n"));
            })
            .catch((reason) => {
                if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "读取失败");
            });
        return () => controller.abort();
    }, []);

    const save = async () => {
        setSaving(true);
        try {
            const result = await updateManjuBatchAdminSettings({
                maxConcurrentPerUser: limit,
                redrawScope: scope,
                redrawWhitelist: whitelist
                    .split(/[\s,，;；]+/)
                    .map((item) => item.trim())
                    .filter(Boolean),
            });
            setData(result);
            setLimit(result.setting.maxConcurrentPerUser);
            setScope(result.setting.redrawScope || "admin");
            setWhitelist((result.setting.redrawWhitelist ?? []).join("\n"));
            message.success("批量转绘设置已保存");
        } catch (reason) {
            message.error(reason instanceof Error ? reason.message : "保存失败");
        } finally {
            setSaving(false);
        }
    };

    const platform = data?.platform;
    const bottlenecks = platform
        ? [
              { label: "活动任务上限（每个账号）", value: platform.activeTaskLimit },
              { label: "Worker 并发数", value: platform.workerConcurrency },
              { label: "全局渠道并发数", value: platform.channelConcurrency },
          ].filter((item) => item.value < limit)
        : [];

    const actions = (
        <Button type="primary" icon={<Save className="size-4" />} loading={saving} disabled={!data} onClick={() => void save()}>
            保存
        </Button>
    );

    return (
        <AdminPageFrame title="批量转绘" description="批量转绘在后台运行，关掉页面也会继续。这里设置每个账号最多同时跑多少条视频，以及转绘引擎的开放范围。" actions={actions} scroll>
            {error ? (
                <p role="alert">{error}</p>
            ) : !data ? (
                <Skeleton active paragraph={{ rows: 4 }} />
            ) : (
                <div className="admin-settings-stack">
                    <SettingsSectionCard icon={<Gauge className="size-4" />} title="单账号同时运行数" description="一条原片算一个。超过的视频在队列里排队，前面的完成后自动开始。范围 1–999，默认 200。">
                        <InputNumber min={1} max={999} precision={0} addonAfter="条视频" value={limit} onChange={(value) => setLimit(Math.max(1, Math.min(999, Number(value || 1))))} />
                        {bottlenecks.length > 0 ? (
                            <div className="mt-3 text-sm" style={{ color: "var(--color-status-warning)" }} role="status">
                                <p>每条视频会同时提交多个模型任务（拉片、出图、出视频），下面这些平台上限比 {limit} 小，实际同时进行的模型任务会被限制在这些值以内，多出来的显示「等待账号空位」：</p>
                                <ul className="mt-1 list-disc pl-5">
                                    {bottlenecks.map((item) => (
                                        <li key={item.label}>
                                            {item.label}：{item.value}
                                        </li>
                                    ))}
                                </ul>
                                <p className="mt-1">
                                    要真正并发，请到 <Link to="/admin/settings/runtime-policy">资源与策略</Link> 调大这些值（订阅套餐的“同时任务数”权益也会限制）。
                                </p>
                            </div>
                        ) : null}
                    </SettingsSectionCard>
                    <SettingsSectionCard icon={<FlaskConical className="size-4" />} title="转绘引擎开放范围" description="决定谁能用「AI 转绘」页和批量转绘的新引擎，默认只开放给管理员。白名单填用户 ID 或邮箱，一行一个。">
                        <Radio.Group
                            value={scope}
                            onChange={(event) => setScope(event.target.value)}
                            options={[
                                { value: "admin", label: "只给管理员" },
                                { value: "whitelist", label: "管理员 + 白名单" },
                                { value: "all", label: "全部用户" },
                            ]}
                        />
                        {scope === "whitelist" ? <Input.TextArea className="mt-3" autoSize={{ minRows: 3, maxRows: 10 }} placeholder="用户 ID 或邮箱，一行一个" value={whitelist} onChange={(event) => setWhitelist(event.target.value)} /> : null}
                        <p className="mt-3">
                            开放范围内的账号，批量转绘的新任务改由转绘引擎跑；已经开跑的旧任务继续在旧引擎跑完。旧引擎还没结束的任务：
                            {data?.legacyRemaining ?? 0} 个{data?.legacyRemaining ? "" : "（可以下线旧引擎）"}。
                        </p>
                    </SettingsSectionCard>
                </div>
            )}
        </AdminPageFrame>
    );
}

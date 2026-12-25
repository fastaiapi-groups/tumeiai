// fastai: native —— 客户端「存储设置」页（/settings/fastai-storage）：本机 / 云端模式、本机目录、占用与设备列表。
// 浏览器里只显示说明。入口在客户端菜单「存储设置…」。

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button } from "antd";
import localforage from "localforage";
import { HardDrive, Cloud } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { SegmentedControl } from "@/components/ui/base/segmented-control";
import { AppModal } from "@/components/ui/product/app-modal";
import { SettingsRow } from "@/components/ui/product/settings-row";
import { useCustomSiteBrand } from "@/lib/site-brand-fastai";
import { http } from "@/services/api/request";
import { fastaiRuntime, type FastaiNativeStorageConfig, type FastaiStorageMode } from "@/services/fastai-native/runtime";

type DeviceView = { id: string; name: string; platform: string; appVersion: string; storageMode: string; lastSeenAt: string; revokedAt?: string };

// 只清理媒体缓存库（与 resource-blob-cache.ts 同名），不动画布、项目等本地数据。
async function clearMediaCache() {
    await Promise.all(["resource_blobs", "resource_blob_meta"].map((storeName) => localforage.createInstance({ name: "tumeiai", storeName }).clear()));
}

function formatBytes(bytes: number) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

const PLATFORM_LABEL: Record<string, string> = { windows: "Windows", macos: "macOS", linux: "Linux", android: "Android" };

export default function FastaiStorageSettingsPage() {
    const { message } = App.useApp();
    const customBrand = useCustomSiteBrand();
    const native = fastaiRuntime.native;
    const storage = fastaiRuntime.can("deviceStorage") ? native?.storage : undefined;
    const [config, setConfig] = useState<FastaiNativeStorageConfig | null>(null);
    const [confirmDevice, setConfirmDevice] = useState(false);
    const [busy, setBusy] = useState(false);
    const queryClient = useQueryClient();
    const devicesQuery = useQuery({
        queryKey: ["fastai-devices"],
        queryFn: () => http.get<{ devices: DeviceView[] }>("/fastai/device/list").then((data) => data.devices),
        enabled: !!storage,
    });

    const refresh = useCallback(async () => {
        if (!storage) return;
        setConfig(await storage.getConfig());
    }, [storage]);

    useEffect(() => {
        void refresh();
        const timer = window.setInterval(() => void refresh(), 5000);
        return () => window.clearInterval(timer);
    }, [refresh]);

    const run = async (action: () => Promise<unknown>, done?: string) => {
        setBusy(true);
        try {
            await action();
            await refresh();
            if (done) message.success(done);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "操作失败");
        } finally {
            setBusy(false);
        }
    };

    const changeMode = (mode: FastaiStorageMode) => {
        if (!storage || mode === config?.mode) return;
        if (mode === "device") {
            setConfirmDevice(true);
            return;
        }
        void run(() => storage.setMode(mode), "已切换为云端存储，之后的新素材保存在云端");
    };

    if (!storage || !native) {
        return (
            <div className="mx-auto max-w-3xl px-6 py-10">
                <h1 className="text-lg font-semibold text-foreground">存储设置</h1>
                <p className="mt-2 text-sm text-foreground/60">{customBrand ? "" : "本机存储只在图灵AI 桌面客户端里可用。"}浏览器版的图片、视频和音频都保存在云端。</p>
            </div>
        );
    }

    const otherDevices = (devicesQuery.data ?? []).filter((device) => device.id !== native.deviceId && !device.revokedAt);

    return (
        <div className="mx-auto max-w-3xl px-6 py-8">
            <h1 className="text-lg font-semibold text-foreground">存储设置</h1>
            <p className="mt-1 text-sm text-foreground/60">选择这台电脑上新增的图片、视频和音频保存在哪里。画布、项目、任务等文字数据始终保存在云端。</p>

            <section className="mt-6">
                <SettingsRow
                    label="素材保存位置"
                    description={config?.mode === "device" ? "原件保存在这台电脑；云端只保留缩略图，不占云端空间。参与生成时会临时上传 24 小时。" : "原件保存在云端，任何设备和浏览器都能打开。"}
                    control={
                        <SegmentedControl<FastaiStorageMode>
                            size="sm"
                            ariaLabel="素材保存位置"
                            value={config?.mode ?? "device"}
                            onChange={changeMode}
                            options={[
                                { value: "device", label: "本机", icon: <HardDrive className="size-3.5" aria-hidden /> },
                                { value: "cloud", label: "云端", icon: <Cloud className="size-3.5" aria-hidden /> },
                            ]}
                        />
                    }
                />
                <SettingsRow
                    label="本机目录"
                    description={config?.root || "读取中…"}
                    control={
                        <div className="flex gap-2">
                            <Button disabled={busy} onClick={() => void run(() => storage.openRoot())}>
                                打开
                            </Button>
                            <Button disabled={busy} onClick={() => void run(() => storage.chooseRoot(), "已更换目录，原有文件已迁移")}>
                                更改…
                            </Button>
                        </div>
                    }
                />
                <SettingsRow
                    label="本机占用"
                    description={
                        config
                            ? `${config.fileCount} 个文件，共 ${formatBytes(config.usedBytes)}；磁盘剩余 ${formatBytes(config.freeBytes)}${config.pendingPulls ? `；${config.pendingPulls} 个生成结果等待下载` : ""}${config.lostCount ? `；${config.lostCount} 个本机文件已丢失（被手动删除或移动）` : ""}`
                            : "读取中…"
                    }
                />
                <SettingsRow
                    label="浏览器缓存"
                    description="页面为加快显示缓存的媒体副本（上限约 2 GB），清理后会按需重新加载。"
                    control={
                        <Button disabled={busy} onClick={() => void run(clearMediaCache, "已清理浏览器缓存")}>
                            清理
                        </Button>
                    }
                />
            </section>

            <section className="mt-8">
                <h2 className="text-sm font-semibold text-foreground">其他设备</h2>
                <p className="mt-1 text-xs text-foreground/55">这些设备上保存的素材在这里只能看到缩略图。丢失电脑时可以移除设备，它将不能再访问本机存储接口。</p>
                {otherDevices.length === 0 ? (
                    <p className="mt-3 text-sm text-foreground/50">没有其他设备。</p>
                ) : (
                    otherDevices.map((device) => (
                        <SettingsRow
                            key={device.id}
                            label={device.name || PLATFORM_LABEL[device.platform] || device.platform}
                            description={`${PLATFORM_LABEL[device.platform] ?? device.platform} · ${device.storageMode === "device" ? "本机存储" : "云端存储"} · 最近使用 ${new Date(device.lastSeenAt).toLocaleString("zh-CN")}`}
                            control={
                                <Button
                                    danger
                                    disabled={busy}
                                    onClick={() =>
                                        void run(async () => {
                                            await http.delete(`/fastai/device/${encodeURIComponent(device.id)}`);
                                            await queryClient.invalidateQueries({ queryKey: ["fastai-devices"] });
                                        }, "已移除设备")
                                    }
                                >
                                    移除
                                </Button>
                            }
                        />
                    ))
                )}
            </section>

            <AppModal
                open={confirmDevice}
                title="改为保存在本机？"
                okText="保存在本机"
                cancelText="取消"
                confirmLoading={busy}
                onCancel={() => setConfirmDevice(false)}
                onOk={() =>
                    void run(async () => {
                        await storage.setMode("device");
                        setConfirmDevice(false);
                    }, "已切换为本机存储")
                }
            >
                <ul className="list-disc space-y-1 pl-5 text-sm text-foreground/75">
                    <li>之后新增的图片、视频和音频原件只保存在这台电脑的本机目录里，云端只留缩略图。</li>
                    <li>换电脑、重装系统、磁盘损坏或手动删除文件后，原件无法找回，平台也无法恢复。</li>
                    <li>浏览器和其他设备只能看到缩略图；分享、导出、团队发布时会提示先上传到云端。</li>
                    <li>已经保存在云端的素材不受影响。</li>
                </ul>
            </AppModal>
        </div>
    );
}

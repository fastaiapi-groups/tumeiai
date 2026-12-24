// fastai: native —— 客户端运行时的页面侧启动模块（由 application.tsx 一行挂接引入）。
//
// 浏览器里什么都不做。客户端里：
// 1. 把当前登录用户同步给壳，壳据此切换本机媒体索引、登记设备、下载生成结果；
// 2. 链路 C：提交生成类请求前，把请求里引用的本机素材先上传为 24 小时暂存副本，服务器才能读取
//    （拦截器覆盖不到的提交直接调 stageDeviceResources）；
// 3. 链路 E：服务器因素材只在本机而拒绝（reason=resource_on_device）时，询问后把素材上传到云端并重试。
// apiClient 拦截器是它唯一允许的用途；业务模块照常使用 http。

import { getActiveUserScope } from "@/lib/user-scope";
import { apiClient, http } from "@/services/api/request";

import { installClientUpdateCheck } from "./client-update-fastai";
import { fastaiRuntime, type FastaiNative } from "./runtime";
import { redrawStagingScope, referencedResourceIds, requiresStaging, retriedTaskId } from "./staging-fastai";

type InternalAxiosRequestConfig = Parameters<NonNullable<Parameters<typeof apiClient.interceptors.request.use>[0]>>[0];
type AxiosError<T> = { config?: InternalAxiosRequestConfig; response?: { status?: number; data?: T } };

const SCOPE_POLL_MS = 1500;
const RETRIED = Symbol("fastaiDeviceRetried");

function requestPath(config: InternalAxiosRequestConfig) {
    const raw = config.url || "";
    try {
        return new URL(raw, "http://local").pathname.replace(/^\/api(?=\/)/, "");
    } catch {
        return raw;
    }
}

type DeviceResourceStatus = { resourceId: string; onDevice: boolean; deviceId?: string; state?: string; originAvailable: boolean };

async function deviceStatuses(ids: string[], signal?: AbortSignal): Promise<DeviceResourceStatus[]> {
    if (!ids.length) return [];
    const data = await http.post<{ resources: DeviceResourceStatus[] }>("/fastai/device/resources/status", { resourceIds: ids.slice(0, 200) }, { signal });
    return data.resources;
}

function syncSession(native: FastaiNative) {
    let last: string | null | undefined;
    const tick = () => {
        const scope = getActiveUserScope();
        // 空间工作区仍是同一个登录用户；壳只关心个人账号。
        const userId = scope && !scope.startsWith("guest") ? scope.split(":team:")[0] : null;
        if (userId === last) return;
        last = userId;
        void native.session.changed(userId).catch(() => undefined);
    };
    tick();
    window.setInterval(tick, SCOPE_POLL_MS);
}

function installStaging(native: FastaiNative) {
    const media = native.media;
    if (!media) return;
    apiClient.interceptors.request.use(async (config) => {
        const method = (config.method || "get").toLowerCase();
        if (method !== "post" && method !== "put" && method !== "patch") return config;
        const path = requestPath(config);
        if (!requiresStaging(path)) return config;
        const retried = retriedTaskId(path);
        // 重试的请求体是空的，素材从原任务里找；查不到就照常提交，由服务器判断。
        const ids = referencedResourceIds(
            retried
                ? await http
                      .get(`/tasks/${encodeURIComponent(retried)}`)
                      .then((task) => (task as { inputJson?: string }).inputJson)
                      .catch(() => "")
                : config.data,
        );
        if (ids.length) await stageDeviceResources(ids);
        const redraw = redrawStagingScope(path);
        if (redraw) await stageRedrawResources(redraw.projectId, redraw.finalOnly);
        return config;
    });
}

/**
 * 链路 C 的单独入口：把这些素材里只在这台电脑上、服务器还没有原件的，先上传为 24 小时暂存副本。
 * 浏览器里、或素材本来就在云端时什么都不做；其他设备上的素材仍由服务器返回 resource_on_device。
 * 给拦截器覆盖不到的提交用（例如 FormData 里带素材 ID 的视频复刻新建）。
 */
export async function stageDeviceResources(ids: string[]) {
    const native = fastaiRuntime.native;
    const media = native?.media;
    if (!native || !media || !fastaiRuntime.can("deviceStorage") || !ids.length) return;
    const local = new Set(await media.has(ids).catch(() => [] as string[]));
    if (!local.size) return;
    // 查不到状态时不能当作已上传：视频会被服务器拒绝，图片会被悄悄换成缩略图。
    const statuses = await deviceStatuses([...local]).catch(() => {
        throw new Error("网络不稳定，本机素材没能传到服务器，请重试");
    });
    const pending = statuses.filter((item) => item.onDevice && !item.originAvailable && item.deviceId === native.deviceId).map((item) => item.resourceId);
    if (!pending.length) return;
    const result = await media.stage(pending);
    if (result.failed.length) throw new Error(`本机素材上传失败：${result.failed[0].message}`);
}

/** 转绘项目里服务器已经清掉副本、只在这台电脑上的素材（原片、分镜图、镜头视频、成片）先补传。 */
export async function stageRedrawResources(projectId: string, finalOnly = false) {
    if (!fastaiRuntime.native?.media || !fastaiRuntime.can("deviceStorage")) return;
    const { resourceIds } = await http.get<{ resourceIds: string[] }>(`/redraw/projects/${encodeURIComponent(projectId)}/device-resources`, { params: finalOnly ? { final: 1 } : {} });
    await stageDeviceResources(resourceIds);
}

/**
 * 视频、音频素材里服务器读不到原件、这里也补不上的，返回 资源 ID → 原因；能用的不出现在结果里。
 * 视频复刻等需要原件的入口在选择时据此置灰，避免提交后才被服务器以 resource_on_device 拒绝。
 * 浏览器里同样适用：只在某台电脑上的素材，浏览器补不上原件。图片服务器会回落缩略图，不必查。
 */
export async function unavailableDeviceResources(ids: string[], signal?: AbortSignal): Promise<Record<string, string>> {
    const statuses = (await deviceStatuses(ids, signal)).filter((item) => item.onDevice && !item.originAvailable);
    if (!statuses.length) return {};
    const native = fastaiRuntime.native;
    const media = native && fastaiRuntime.can("deviceStorage") ? native.media : undefined;
    const local = new Set(media ? await media.has(statuses.map((item) => item.resourceId)).catch(() => [] as string[]) : []);
    const reasons: Record<string, string> = {};
    for (const item of statuses) {
        if (local.has(item.resourceId)) continue;
        if (item.state === "lost") reasons[item.resourceId] = "原件已丢失：服务器和保存它的电脑上都找不到，请重新上传";
        else if (!native) reasons[item.resourceId] = "原件只保存在某台电脑上，请在那台电脑的客户端里选择";
        else if (item.deviceId === native.deviceId) reasons[item.resourceId] = "这台电脑上找不到原件了，请重新上传";
        else reasons[item.resourceId] = "原件保存在另一台电脑上，请在那台电脑的客户端里选择";
    }
    return reasons;
}

function installPromoteOnDemand(native: FastaiNative) {
    const media = native.media;
    if (!media) return;
    apiClient.interceptors.response.use(undefined, async (error: AxiosError<{ reason?: string }>) => {
        const config = error.config as (InternalAxiosRequestConfig & { [RETRIED]?: boolean }) | undefined;
        if (!config || config[RETRIED] || error.response?.data?.reason !== "resource_on_device") throw error;
        if ((config.method || "get").toLowerCase() === "get") throw error;
        const ids = referencedResourceIds(config.data);
        const local = await media.has(ids).catch(() => [] as string[]);
        if (!local.length) throw error;
        const confirm = native.dialog?.confirm ?? (async ({ message, detail }: { message: string; detail?: string }) => window.confirm(`${message}\n\n${detail ?? ""}`));
        const accepted = await confirm({
            message: "这一步需要素材的云端原件",
            detail: `有 ${local.length} 个素材只保存在这台电脑上。分享、导出、团队发布等需要云端原件，上传后会一直保存在云端。是否上传并继续？`,
            ok: "上传并继续",
            cancel: "取消",
        });
        if (!accepted) throw error;
        const result = await media.promote(local);
        if (result.failed.length) throw error;
        config[RETRIED] = true;
        return apiClient.request(config);
    });
}

export function installFastaiNative() {
    const native = fastaiRuntime.native;
    if (!native) return;
    syncSession(native);
    installClientUpdateCheck();
    if (fastaiRuntime.can("deviceStorage")) {
        installStaging(native);
        installPromoteOnDemand(native);
    }
}

installFastaiNative();

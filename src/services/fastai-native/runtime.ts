// fastai: native —— 运行环境的唯一判断入口：浏览器还是图灵AI 客户端。
//
// 依据是客户端壳的 preload 注入的 window.fastaiNative（先于页面脚本执行，启动时同步可知）。
// 不看 UA；壳版本旧或缺少某项能力时只关闭该项，回落 Web 行为。
// 设计见 docs/content/docs/backend/fastai-native-clients.mdx 第 5、17 节。

export type FastaiStorageMode = "cloud" | "device";

export type FastaiNativeStorageConfig = {
    mode: FastaiStorageMode;
    root: string;
    freeBytes: number;
    usedBytes: number;
    fileCount: number;
    pendingPulls: number;
    lostCount: number;
};

export type FastaiNativeImportTicket = { token: string; sha256: string; size: number };

export type FastaiNativeTransferResult = { done: string[]; failed: { id: string; message: string }[] };

export type FastaiNativeProgress = { resourceId: string; loaded: number; total: number; phase: "pull" | "stage" | "promote" };

export interface FastaiNative {
    version: number;
    platform: "windows" | "macos" | "linux" | "android";
    deviceId: string;
    appVersion: string;
    capabilities: string[];
    openExternal(url: string): Promise<boolean>;
    session: { changed(userId: string | null): Promise<boolean> };
    dialog?: { confirm(options: { message: string; detail?: string; ok?: string; cancel?: string }): Promise<boolean> };
    storage?: {
        getConfig(): Promise<FastaiNativeStorageConfig>;
        setMode(mode: FastaiStorageMode): Promise<FastaiNativeStorageConfig>;
        chooseRoot(): Promise<FastaiNativeStorageConfig | null>;
        openRoot(): Promise<void>;
    };
    media?: {
        /** inputId 是页面里放着待导入文件的隐藏 <input type=file> 的 id（File 不能经 contextBridge 传递）。 */
        prepareImport(inputId: string): Promise<FastaiNativeImportTicket>;
        commitImport(token: string, resourceId: string, mimeType: string): Promise<void>;
        abortImport(token: string): Promise<void>;
        has(resourceIds: string[]): Promise<string[]>;
        stage(resourceIds: string[]): Promise<FastaiNativeTransferResult>;
        promote(resourceIds: string[]): Promise<FastaiNativeTransferResult>;
        reveal(resourceId: string): Promise<boolean>;
        onProgress(listener: (event: FastaiNativeProgress) => void): () => void;
    };
}

export type FastaiCapability = "openExternal" | "nativeOAuth" | "deviceStorage" | "nativeDownload" | "revealFile" | "nativeDialog" | "appUpdate";

declare global {
    interface Window {
        fastaiNative?: FastaiNative;
    }
}

const SUPPORTED_VERSION = 1;

function detect(): FastaiNative | null {
    if (typeof window === "undefined") return null;
    const native = window.fastaiNative;
    if (!native || typeof native.version !== "number" || native.version < SUPPORTED_VERSION) return null;
    return native;
}

const native = detect();

export const fastaiRuntime = {
    kind: (native ? (native.platform === "android" ? "android" : "desktop") : "browser") as "browser" | "desktop" | "android",
    native,
    can(capability: FastaiCapability): boolean {
        if (!native) return false;
        const declared = Array.isArray(native.capabilities) && native.capabilities.includes(capability);
        if (!declared) return false;
        if (capability === "deviceStorage") return !!native.storage && !!native.media;
        if (capability === "nativeDialog") return !!native.dialog;
        return true;
    },
};

export function isFastaiClient() {
    return fastaiRuntime.native !== null;
}

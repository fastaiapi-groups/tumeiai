// fastai: native —— 客户端新版本提醒。
//
// 0.1.2 及更早的客户端不能自己更新；由页面查已发布的版本并提醒下载，
// 已经装出去的旧版本不用重装也能收到。同一个版本选了「以后再说」，三天内不再提醒。

import { getClientUpdatesCatalog } from "@/services/api/fastai-client-updates";

import { fastaiRuntime } from "./runtime";

const PRODUCT_ID = "turing-desktop";
const SNOOZE_KEY = "fastai:client-update-snooze";
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;
const FIRST_CHECK_MS = 15_000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** 按数字逐段比较；预发布后缀不参与，读不懂的版本号当作不更新。 */
export function isNewerVersion(candidate: string, current: string) {
    const parse = (value: string) => (/^v?(\d+(?:\.\d+)*)/.exec(value.trim())?.[1] || "").split(".").map(Number);
    const next = parse(candidate);
    const now = parse(current);
    if (next.some(Number.isNaN) || now.some(Number.isNaN) || !/\d/.test(candidate) || !/\d/.test(current)) return false;
    for (let index = 0; index < Math.max(next.length, now.length); index++) {
        const diff = (next[index] || 0) - (now[index] || 0);
        if (diff) return diff > 0;
    }
    return false;
}

export function isSnoozed(raw: string | null, version: string, now: number) {
    const [snoozed, at] = (raw || "").split("@");
    return snoozed === version && now - Number(at) < SNOOZE_MS;
}

async function checkClientUpdate() {
    const native = fastaiRuntime.native;
    // 0.1.3 起客户端自己检查、下载并安装更新，页面不再提醒。
    if (!native?.dialog || !fastaiRuntime.can("openExternal") || fastaiRuntime.can("appUpdate")) return;
    const catalog = await getClientUpdatesCatalog({ product: PRODUCT_ID });
    const release = catalog.productLines.flatMap((line) => line.products).find((product) => product.productId === PRODUCT_ID)?.current;
    if (!release || release.status !== "published" || !release.assets.some((asset) => asset.platform === native.platform)) return;
    if (!isNewerVersion(release.version, native.appVersion) || isSnoozed(window.localStorage.getItem(SNOOZE_KEY), release.version, Date.now())) return;
    const accepted = await native.dialog.confirm({
        message: `图灵AI ${release.version} 已发布`,
        detail: `你现在用的是 ${native.appVersion}。${release.notes ? `\n\n${release.notes}\n\n` : ""}下载后安装即可，本机保存的素材不受影响。`,
        ok: "去下载",
        cancel: "以后再说",
    });
    window.localStorage.setItem(SNOOZE_KEY, `${release.version}@${Date.now()}`);
    if (accepted) await native.openExternal(new URL(`/download?product=${PRODUCT_ID}`, window.location.origin).toString());
}

export function installClientUpdateCheck() {
    if (fastaiRuntime.kind !== "desktop") return;
    const run = () => void checkClientUpdate().catch(() => undefined);
    window.setTimeout(run, FIRST_CHECK_MS);
    window.setInterval(run, CHECK_INTERVAL_MS);
}

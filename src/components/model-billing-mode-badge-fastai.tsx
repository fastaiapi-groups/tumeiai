import { modelOptionName, resolveModelChannel, type AiConfig } from "@/stores/use-config-store";

// fastai: 视频模型行在名称旁标出「按秒 / 按条」，同一分组里混有两种计费时一眼能分开。
const BADGES = {
    per_second: { text: "按秒", className: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30" },
    fixed_request: { text: "按条", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
} as const;

export function FastaiBillingModeBadge({ config, model }: { config: AiConfig; model: string }) {
    const cost = resolveModelChannel(config, model).modelCosts?.find((item) => item.model === modelOptionName(model));
    const badge = cost?.capability !== "video" ? undefined : cost.billingMode === "per_second" || cost.billingMode === "fixed_request" ? BADGES[cost.billingMode] : undefined;
    if (!badge) return null;
    return <span className={`shrink-0 rounded border px-2 py-0.5 text-[var(--fs-label)] font-semibold leading-none ${badge.className}`}>{badge.text}</span>;
}

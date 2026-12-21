import { Clapperboard, Timer } from "lucide-react";

import { modelOptionName, resolveModelChannel, type AiConfig } from "@/stores/use-config-store";

// fastai: 视频模型行左上角标出「按秒 / 按条」，同一分组里混有两种计费时一眼能分开。
const BADGES = {
    per_second: { text: "按秒", Icon: Timer, className: "from-amber-400 to-orange-500 shadow-orange-500/30" },
    fixed_request: { text: "按条", Icon: Clapperboard, className: "from-emerald-400 to-teal-500 shadow-teal-500/30" },
} as const;

export function FastaiBillingModeBadge({ config, model }: { config: AiConfig; model: string }) {
    const cost = resolveModelChannel(config, model).modelCosts?.find((item) => item.model === modelOptionName(model));
    if (cost?.capability !== "video" || (cost.billingMode !== "per_second" && cost.billingMode !== "fixed_request")) return null;
    const { text, Icon, className } = BADGES[cost.billingMode];
    return (
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r px-2 py-[3px] text-[var(--fs-tiny)] font-semibold leading-none text-white shadow-sm ${className}`}>
            <Icon className="size-3" aria-hidden="true" strokeWidth={2.5} />
            {text}
        </span>
    );
}

// fastai: 型号选择器的行内容与顺序：显示中转上的型号 ID、合并同一型号、后台排序相同时量大稳定的在前。
import { modelOptionName, resolveModelChannel, type AiConfig } from "@/stores/use-config-store";
import type { PublicChannelModelAvailability } from "@/services/api/logical-models";

type PickerRow = { key: string; label: string; models: string[] };

/** current 是当前选中的型号；isUsable 判断型号能否用于当前输入。 */
export type FastaiPickerPreference = { current?: string; isUsable?: (model: string) => boolean };

function costOf(config: AiConfig, value: string) {
    return resolveModelChannel(config, value).modelCosts?.find((item) => item.model === modelOptionName(value));
}

/** 中转上的型号 ID；个人渠道和旧目录数据没有这个字段，返回空串。 */
export function fastaiRelayModelId(config: AiConfig, value: string) {
    return costOf(config, value)?.relayModelId?.trim() || "";
}

const normalized = (text: string) => text.toLowerCase().replace(/[\s_-]+/g, "");

/** 行名改为型号 ID 后，原版本名里与 ID 不重复的部分（如「H3 画质增强」）作为备注保留。 */
export function fastaiRowNote(label: string | undefined, relayModelId: string) {
    if (!label || !relayModelId) return "";
    return label
        .split(" · ")
        .filter((part) => part.trim() && normalized(part) !== normalized(relayModelId))
        .join(" · ");
}

/**
 * 近 7 天的「量大稳定」分：调用量 × 成功率²，成功率低的大流量型号不会压过稳定的型号。
 * 某天样本不足、没有公布成功率时，依次用近 24 小时成功率、最近 10 次结果代替；没有调用记录为 0。
 */
export function fastaiStabilityScore(availability: PublicChannelModelAvailability | undefined) {
    if (!availability) return 0;
    const recent = availability.recentResults ?? [];
    const fallback = availability.rate24h ?? (recent.length ? recent.filter(Boolean).length / recent.length : 0);
    let total = 0;
    let succeeded = 0;
    for (const day of availability.trend7d ?? []) {
        total += day.sampleCount;
        succeeded += day.sampleCount * (day.rate ?? fallback);
    }
    return total ? (succeeded * succeeded) / total : 0;
}

/** 是否后台设置的默认视频模型：按型号键或中转型号 ID 匹配，不区分大小写。 */
export function fastaiMatchesDefaultVideoModel(config: AiConfig, value: string) {
    const target = config.fastaiDefaultVideoModel?.trim().toLowerCase();
    if (!target || costOf(config, value)?.capability !== "video") return false;
    return modelOptionName(value).toLowerCase() === target || fastaiRelayModelId(config, value).toLowerCase() === target;
}

export function fastaiModelScore(config: AiConfig, value: string) {
    return fastaiStabilityScore(costOf(config, value)?.availability);
}

function sortRows(config: AiConfig, rows: PickerRow[]) {
    const ranks = new Map(rows.map((row) => [row, { order: costOf(config, row.models[0])?.sortOrder ?? 0, pinned: Number(fastaiMatchesDefaultVideoModel(config, row.models[0])), score: fastaiModelScore(config, row.models[0]) }]));
    // 都相同时返回 0，保留传入的顺序。
    rows.sort((left, right) => ranks.get(right)!.pinned - ranks.get(left)!.pinned || ranks.get(left)!.order - ranks.get(right)!.order || ranks.get(right)!.score - ranks.get(left)!.score);
}

/** 型号 ID、协议、计费方式和后台版本名全部相同才算同一型号；协议不同时可选参数也不同，分开显示。 */
function identityOf(config: AiConfig, value: string) {
    const cost = costOf(config, value);
    const id = cost?.relayModelId?.trim();
    if (!cost || !id) return value;
    return JSON.stringify([id.toLowerCase(), cost.model.toLowerCase(), cost.capability, cost.protocol ?? "", cost.billingMode, cost.displayName?.trim() ?? "", cost.channelLabel?.trim() ?? ""]);
}

/** 默认视频模型置顶，其余按后台排序值、量大稳定排好，然后同一型号只留一行：当前选中的优先，其次是排在最前且能用的。 */
export function fastaiArrangeRows<Row extends PickerRow>(config: AiConfig, rows: Row[], preference: FastaiPickerPreference = {}): Row[] {
    const sorted = [...rows];
    sortRows(config, sorted);
    const kept = new Map<string, Row>();
    for (const row of sorted) {
        const identity = identityOf(config, row.models[0]);
        const existing = kept.get(identity);
        if (!existing) {
            kept.set(identity, row);
            continue;
        }
        if (existing.models[0] === preference.current) continue;
        const usable = preference.isUsable;
        // Map 保留首次写入的位置，替换代表型号不改变这一行的排位。
        if (row.models[0] === preference.current || (usable && !usable(existing.models[0]) && usable(row.models[0]))) kept.set(identity, row);
    }
    return Array.from(kept.values());
}

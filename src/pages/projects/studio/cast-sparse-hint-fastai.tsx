// fastai: 角色外貌只有“未知”、待补说明等占位时，在资产卡片上提示补充后再生图。
// 判断规则与后端 CleanCastPlaceholdersFastai 一致：去掉整段是占位词的片段后，剩下的描述太短就提示。
import type { DramaCast } from "@/services/api/drama";

const PLACEHOLDERS = new Set(["未知", "不详", "待定", "暂无", "未提及", "未说明", "无"]);
const MIN_CHARS = 12;

export function castAppearanceTooSparseFastai(cast: Pick<DramaCast, "kind" | "appearance">) {
    if (cast.kind !== "character") return false;
    const kept = (cast.appearance || "")
        .split("，")
        .map((part) => part.trim().replace(/。+$/, ""))
        .filter((part) => part && !PLACEHOLDERS.has(part) && !(part.includes("待后续") && part.includes("补充")));
    return kept.join("").length < MIN_CHARS;
}

export function CastSparseHintFastai({ cast }: { cast: Pick<DramaCast, "kind" | "appearance"> }) {
    if (!castAppearanceTooSparseFastai(cast)) return null;
    return (
        <span style={{ color: "var(--status-warning)" }} title="外貌设定只有占位或过于简略，生图容易跑偏、几个角色长得一样。建议补充性别、年龄、发型、服装后再重新生成。">
            设定过简，建议补充外貌后再生图
        </span>
    );
}

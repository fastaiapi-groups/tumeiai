// fastai: 台词整段文本编辑：每句一行「编号 说话人：台词」。编号对应原来的时间，删掉一行就是删掉这句。
import type { RedrawAsset, RedrawLine } from "@/services/api/redraw-fastai";

const FIXED: Record<string, RedrawLine["speakerType"]> = { 旁白: "narrator", 多人: "mixed", 非剧情: "non_story" };
const FIXED_NAME: Record<string, string> = { narrator: "旁白", mixed: "多人", non_story: "非剧情" };

function speakerText(line: RedrawLine, characters: RedrawAsset[]) {
    if (line.speakerType === "character") return characters.find((asset) => asset.key === line.characterId)?.name ?? "";
    if (line.speakerType === "voice") return `画外音·${line.voiceName || "画外音"}`;
    return FIXED_NAME[line.speakerType] ?? "";
}

export function redrawLinesToText(lines: RedrawLine[], characters: RedrawAsset[]) {
    return lines.map((line) => `${line.no} ${speakerText(line, characters)}：${line.text.replace(/\s*\n\s*/g, " ")}`).join("\n");
}

/** 解析整段文本；只要有一行看不懂就返回 problems，不保存半份。 */
export function redrawTextToLines(text: string, base: RedrawLine[], characters: RedrawAsset[]): { lines: RedrawLine[]; problems: string[] } {
    const byNo = new Map(base.map((line) => [line.no, line]));
    const byName = new Map(characters.map((asset) => [asset.name, asset.key]));
    const problems: string[] = [];
    const seen = new Set<string>();
    const lines: RedrawLine[] = [];
    text.split("\n").forEach((raw, index) => {
        const row = raw.trim();
        if (!row) return;
        const at = `第 ${index + 1} 行`;
        const match = /^(\S+)\s+([^：:]*)[：:](.*)$/.exec(row);
        const old = match ? byNo.get(match[1]) : undefined;
        if (!match || !old) return void problems.push(`${at}要写成「编号 说话人：台词」，编号用原来的`);
        if (seen.has(old.no)) return void problems.push(`${at}的编号 ${old.no} 重复了`);
        seen.add(old.no);
        const speaker = match[2].trim();
        const words = match[3].trim();
        if (!words) return void problems.push(`${at}没有台词，不要这句就整行删掉`);
        if (speaker === speakerText(old, characters)) return void lines.push(old.text.replace(/\s*\n\s*/g, " ") === words ? old : { ...old, text: words });
        const next: RedrawLine = { ...old, text: words, characterId: undefined, voiceName: undefined };
        if (byName.has(speaker)) lines.push({ ...next, speakerType: "character", characterId: byName.get(speaker) });
        else if (FIXED[speaker]) lines.push({ ...next, speakerType: FIXED[speaker] });
        else if (speaker.startsWith("画外音")) lines.push({ ...next, speakerType: "voice", voiceName: speaker.replace(/^画外音[·•]?/, "") || "画外音" });
        else problems.push(`${at}的说话人「${speaker || "空"}」不在角色里`);
    });
    return { lines, problems };
}

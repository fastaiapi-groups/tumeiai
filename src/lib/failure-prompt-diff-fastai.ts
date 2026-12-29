// fastai: 对比 AI 优化前后的提示词，给弹窗列出「原文 → 新文」并在全文里标出改动。
// 只做纯文本计算；用户继续手改优化后的内容时也用同一套结果。

export type PromptDiffPart = { type: "same" | "add" | "del"; text: string };

export type PromptChange = {
    dialogue: boolean;
    /** 所在位置，例如镜头号、分段标题或台词前面的说话人。 */
    label: string;
    before: string;
    after: string;
    parts: PromptDiffPart[];
};

export type PromptDiff = {
    /** 按新提示词顺序排列的全文，删除的内容也保留在原位置。 */
    parts: PromptDiffPart[];
    changes: PromptChange[];
};

const DIALOGUE = /<d>[\s\S]*?<\/d>/gi;
const MAX_CELLS = 4_000_000;

type Pair = { before: string[]; after: string[]; same: boolean };

/** 台词整句作为一个单位，其余按句子拆，改一个词时不会把整段都标成改动。 */
function units(value: string) {
    return value.split(/(<d>[\s\S]*?<\/d>)/i).flatMap((part) => (isDialogue(part) ? [part] : part.match(/[^。；！？\n]*[。；！？\n]+|[^。；！？\n]+/g) || []));
}

function tokens(value: string) {
    return value.match(/[\p{Script=Latin}\p{N}'’]+|\s+|[\s\S]/gu) || [];
}

function isDialogue(value: string) {
    return /^<d>/i.test(value);
}

/** 最长公共子序列；两边都很长又几乎没有相同内容时整块当作替换，避免页面卡住。 */
function align(before: string[], after: string[]): Pair[] {
    let start = 0;
    while (start < before.length && start < after.length && before[start] === after[start]) start += 1;
    let endBefore = before.length;
    let endAfter = after.length;
    while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
        endBefore -= 1;
        endAfter -= 1;
    }
    const left = before.slice(start, endBefore);
    const right = after.slice(start, endAfter);
    const pairs: Pair[] = [];
    const push = (same: boolean, from: string[], to: string[]) => {
        if (!from.length && !to.length) return;
        const last = pairs.at(-1);
        if (last && last.same === same) {
            last.before.push(...from);
            last.after.push(...to);
        } else pairs.push({ same, before: [...from], after: [...to] });
    };
    push(true, before.slice(0, start), after.slice(0, start));
    if (!left.length || !right.length || left.length * right.length > MAX_CELLS) push(false, left, right);
    else {
        const width = right.length + 1;
        const table = new Uint32Array((left.length + 1) * width);
        for (let row = left.length - 1; row >= 0; row -= 1)
            for (let column = right.length - 1; column >= 0; column -= 1)
                table[row * width + column] = left[row] === right[column] ? table[(row + 1) * width + column + 1]! + 1 : Math.max(table[(row + 1) * width + column]!, table[row * width + column + 1]!);
        let row = 0;
        let column = 0;
        while (row < left.length && column < right.length) {
            if (left[row] === right[column]) push(true, [left[row++]!], [right[column++]!]);
            else if (table[(row + 1) * width + column]! >= table[row * width + column + 1]!) push(false, [left[row++]!], []);
            else push(false, [], [right[column++]!]);
        }
        push(false, left.slice(row), right.slice(column));
    }
    push(true, before.slice(endBefore), after.slice(endAfter));
    return pairs;
}

/** 两处改动之间只隔着空格或标点时并成一处，避免逐词交替的碎片。 */
function joinFragments(pairs: Pair[]) {
    const joined: Pair[] = [];
    pairs.forEach((pair, index) => {
        const gap = pair.same && index > 0 && index < pairs.length - 1 && !/[\p{L}\p{N}]/u.test(pair.after.join(""));
        const last = joined.at(-1);
        if (last && !last.same && (gap || !pair.same)) {
            last.before.push(...pair.before);
            last.after.push(...pair.after);
        } else joined.push({ same: pair.same, before: [...pair.before], after: [...pair.after] });
    });
    return joined;
}

/** 句子内部逐词标记；相同内容太少时整句替换，比零碎的高亮更好读。 */
function inlineParts(before: string, after: string): PromptDiffPart[] {
    const whole = [
        { type: "del" as const, text: before },
        { type: "add" as const, text: after },
    ].filter((part) => part.text);
    if (!before || !after) return whole;
    // 台词标记没变时单独保留，只比较真正念出来的文字，全文和逐条对照的高亮才一致。
    const open = before.match(/^<d>(?:\s*\[[^\]]*\])?/i)?.[0];
    if (open && after.startsWith(open) && /<\/d>$/i.test(before) && /<\/d>$/i.test(after)) {
        const body = (value: string) => value.slice(open.length, -4);
        return [{ type: "same", text: open }, ...inlineParts(body(before), body(after)), { type: "same", text: after.slice(-4) }];
    }
    const pairs = joinFragments(align(tokens(before), tokens(after)));
    const shared = pairs.filter((pair) => pair.same).reduce((total, pair) => total + pair.after.join("").trim().length, 0);
    if (shared < Math.max(before.length, after.length) * 0.35) return whole;
    return pairs.flatMap((pair): PromptDiffPart[] =>
        pair.same
            ? [{ type: "same", text: pair.after.join("") }]
            : [
                  { type: "del" as const, text: pair.before.join("") },
                  { type: "add" as const, text: pair.after.join("") },
              ].filter((part) => part.text),
    );
}

const POSITION = /镜头\s*[\d一二三四五六七八九十]+|【[^】\n]{1,24}】|^#{1,4}\s*[^\n]{1,24}/gm;

function shorten(value: string, length: number) {
    return value.length > length ? `${value.slice(0, length)}…` : value;
}

/** 台词用前面的说话人那一行，描述用最近的镜头号或标题。 */
function labelBefore(preceding: string, dialogue: boolean, current = "") {
    if (dialogue) {
        const line = preceding
            .replace(DIALOGUE, "\n")
            .split("\n")
            .reverse()
            .find((item) => item.trim());
        if (line) return shorten(line.trim().replace(/[：:，,｜|\s]+$/, ""), 48);
    }
    return ([...current.matchAll(POSITION)][0] || [...preceding.matchAll(POSITION)].at(-1))?.[0].replace(/^#+\s*/, "").trim() || "";
}

function plainDialogue(value: string) {
    return value
        .replace(/^<d>\s*(?:\[[^\]]*\])?/i, "")
        .replace(/<\/d>$/i, "")
        .trim();
}

function dialogues(value: string) {
    return [...value.matchAll(DIALOGUE)].map((match) => ({ text: match[0], index: match.index }));
}

export function diffPrompt(original: string, optimized: string): PromptDiff {
    if (original === optimized) return { parts: original ? [{ type: "same", text: original }] : [], changes: [] };
    const parts: PromptDiffPart[] = [];
    const found: Array<PromptChange & { at: number }> = [];
    const add = (next: PromptDiffPart[]) => {
        for (const part of next) {
            const last = parts.at(-1);
            if (last?.type === part.type) last.text += part.text;
            else parts.push({ ...part });
        }
    };

    // 台词数量没变时按顺序一一对应，整体精简后也能准确列出每句台词改成了什么。
    const oldLines = dialogues(original);
    const newLines = dialogues(optimized);
    const paired = oldLines.length === newLines.length;
    if (paired)
        oldLines.forEach((line, index) => {
            const next = newLines[index]!;
            const before = plainDialogue(line.text);
            const after = plainDialogue(next.text);
            if (before !== after) found.push({ dialogue: true, label: labelBefore(original.slice(0, line.index), true), before, after, parts: inlineParts(before, after), at: line.index });
        });

    let offset = 0;
    for (const pair of align(units(original), units(optimized))) {
        if (pair.same) {
            add([{ type: "same", text: pair.after.join("") }]);
            offset += pair.before.join("").length;
            continue;
        }
        const matched = pair.before.length === pair.after.length;
        const rows = matched ? pair.before.map((before, index) => [before, pair.after[index]!] as const) : [[pair.before.join(""), pair.after.join("")] as const];
        for (const [before, after] of rows) {
            add(inlineParts(before, after));
            const at = offset;
            offset += before.length;
            const dialogue = isDialogue(before || after);
            if (paired && dialogue && matched) continue;
            // 台词已经单独列出，描述里不再重复。
            const clean = (value: string) => (paired ? value.replace(DIALOGUE, "") : value).trim();
            const oldText = dialogue && matched ? plainDialogue(before) : clean(before);
            const newText = dialogue && matched ? plainDialogue(after) : clean(after);
            if (oldText === newText) continue;
            found.push({ dialogue: dialogue && matched, label: labelBefore(original.slice(0, at), dialogue && matched, before), before: oldText, after: newText, parts: inlineParts(oldText, newText), at });
        }
    }
    found.sort((left, right) => left.at - right.at);
    return { parts, changes: found.map(({ at: _at, ...change }) => change) };
}

/** 给用户复制的改动清单，便于发给合作方核对。 */
export function promptChangeListText(changes: PromptChange[]) {
    return [`共改动 ${changes.length} 处`, ...changes.map((change, index) => `${index + 1}. ${change.dialogue ? "台词" : "描述"}${change.label ? `｜${change.label}` : ""}\n原：${change.before || "（无）"}\n改：${change.after || "（删除）"}`)].join(
        "\n\n",
    );
}

// fastai: 剧本书（P3，§18.8 对照）——整集梗概、改编设置、逐镜头原片台词与二创剧本对照；可导出 Word 或打印成 PDF。
import { Button } from "antd";
import { useMemo } from "react";

import type { RedrawProject } from "@/services/api/redraw-fastai";

import { formatRedrawDuration } from "./fastai-redraw-shared";

const DIRECTION_LABEL: Record<string, string> = { keep: "保留原剧本", people: "换人物", partial: "局部改编", rewrite: "重写剧情", culture: "换国家文化" };
const POLICY_LABEL: Record<string, string> = { keep: "尽量保留原意", localize: "本地化改写", shorten: "缩短改写" };

function escapeHTML(text: string) {
    return text.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
}

type BookShot = { idx: number; seconds: string; scene: string; original: string[]; adapted: string[] };

/** 把项目整理成剧本书的段落；原片台词按镜头分组，二创台词把说话人 id 换成人物名。 */
function buildBook(project: RedrawProject) {
    const cast = project.creative?.cast;
    const castName = new Map((cast?.characters ?? []).map((c) => [c.id, c.name]));
    const assetName = new Map(project.assets.map((a) => [a.key, a.name]));
    const speaker = (id: string) => castName.get(id) ?? assetName.get(id) ?? (id === "narrator" ? "旁白" : id.startsWith("voice:") ? id.slice(6) : id);
    const shots: BookShot[] = project.shots.map((shot) => ({
        idx: shot.idx,
        seconds: formatRedrawDuration(shot.sourceEndMs - shot.sourceStartMs),
        scene: shot.script?.scene ?? "",
        original: project.lines
            .filter((line) => line.shot === shot.idx && line.speakerType !== "non_story")
            .map((line) => `${line.characterId ? (assetName.get(line.characterId) ?? line.characterId) : line.voiceName || (line.speakerType === "narrator" ? "旁白" : "未认出")}：${line.text}`),
        adapted: (shot.script?.lines ?? []).map((line) => `${speaker(line.speaker)}：${line.text}`),
    }));
    return { cast, shots };
}

function bookHTML(project: RedrawProject) {
    const { cast, shots } = buildBook(project);
    const loc = project.settings.localization;
    const rows = shots
        .map((shot) => `<tr><td>${shot.idx + 1}<br/><small>${escapeHTML(shot.seconds)}</small></td><td>${escapeHTML(shot.scene)}</td><td>${shot.original.map(escapeHTML).join("<br/>")}</td><td>${shot.adapted.map(escapeHTML).join("<br/>")}</td></tr>`)
        .join("");
    const people = (cast?.characters ?? []).map((c) => `<li><b>${escapeHTML(c.name)}</b>（${escapeHTML(c.role)}）：${escapeHTML(c.appearance)}；${escapeHTML(c.outfit)}</li>`).join("");
    return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeHTML(project.title)} 剧本书</title>
<style>body{font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-size:12pt;line-height:1.6;margin:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:6px;vertical-align:top}th{background:#f2f2f2}small{color:#666}</style></head><body>
<h1>${escapeHTML(project.title)} 剧本书</h1>
<p>${project.seriesName ? `剧名：${escapeHTML(project.seriesName)}　` : ""}时长：${escapeHTML(formatRedrawDuration(project.durationMs))}　镜头：${shots.length}</p>
<h2>改编设置</h2>
<p>画风：${escapeHTML(loc?.style?.name ?? "")}　方向：${escapeHTML(DIRECTION_LABEL[loc?.direction ?? ""] ?? "")}　地区：${escapeHTML(loc?.region || "不变")}　台词：${escapeHTML(POLICY_LABEL[loc?.linePolicy ?? ""] ?? "")}</p>
<h2>梗概</h2><p>${escapeHTML(cast?.synopsis || project.storySummary || "")}</p>
${people ? `<h2>人物</h2><ul>${people}</ul>` : ""}
<h2>逐镜头对照</h2>
<table><thead><tr><th style="width:8%">镜头</th><th style="width:16%">场景</th><th>原片台词</th><th>二创台词</th></tr></thead><tbody>${rows}</tbody></table>
</body></html>`;
}

export function ScriptBookPanel({ project }: { project: RedrawProject }) {
    const book = useMemo(() => buildBook(project), [project]);
    const downloadWord = () => {
        // Word 能直接打开 HTML 正文的 .doc 文件，排版与页面一致。
        const url = URL.createObjectURL(new Blob(["\ufeff", bookHTML(project)], { type: "application/msword" }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `${project.title}-剧本书.doc`;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const print = () => {
        const win = window.open("", "_blank");
        if (!win) return;
        win.document.write(bookHTML(project));
        win.document.close();
        win.focus();
        win.print();
    };
    if (!book.cast && !book.shots.some((shot) => shot.adapted.length)) return <p className="fastai-redraw-muted">人物表和二创剧本完成后生成剧本书。</p>;
    return (
        <div className="fastai-redraw-book">
            <div className="fastai-redraw-row">
                <span className="fastai-redraw-muted">梗概、人物和逐镜头的原片台词与二创台词对照。</span>
                <span className="fastai-redraw-spacer" />
                <Button size="small" onClick={downloadWord}>
                    导出 Word
                </Button>
                <Button size="small" onClick={print}>
                    打印 / 存 PDF
                </Button>
            </div>
            {book.cast?.synopsis ? <p>{book.cast.synopsis}</p> : null}
            <table className="fastai-redraw-book-table">
                <thead>
                    <tr>
                        <th>镜头</th>
                        <th>场景</th>
                        <th>原片台词</th>
                        <th>二创台词</th>
                    </tr>
                </thead>
                <tbody>
                    {book.shots.map((shot) => (
                        <tr key={shot.idx}>
                            <td>
                                {shot.idx + 1}
                                <br />
                                <small className="fastai-redraw-muted">{shot.seconds}</small>
                            </td>
                            <td>{shot.scene}</td>
                            <td>
                                {shot.original.map((line, i) => (
                                    <div key={i}>{line}</div>
                                ))}
                            </td>
                            <td>
                                {shot.adapted.map((line, i) => (
                                    <div key={i}>{line}</div>
                                ))}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

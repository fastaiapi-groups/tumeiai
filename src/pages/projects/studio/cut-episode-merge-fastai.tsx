import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Checkbox, InputNumber } from "antd";
import { ListPlus } from "lucide-react";
import { AppModal } from "@/components/ui/product/app-modal";
import { dramaSummaryQuery } from "@/lib/drama/drama-summary-query";
import { episodeMergeAvailability } from "@/lib/drama/episode-merge-fastai";
import type { EpisodeMergeOptions } from "@/services/drama-episode-merge-fastai";
import "./cut-episode-merge-fastai.css";

/** fastai: 成片编辑器「追加其他集」：多选本作品其他剧集，按集号顺序追加到当前时间线末尾。 */
export function CutEpisodeMergeButton({ projectId, episodeId, disabled, onConfirm }: { projectId: string; episodeId: string; disabled: boolean; onConfirm: (options: EpisodeMergeOptions) => void }) {
    const [open, setOpen] = useState(false);
    const [picked, setPicked] = useState<string[]>([]);
    const [titleCard, setTitleCard] = useState(false);
    const [seconds, setSeconds] = useState<number | null>(2);
    const summary = useQuery({ ...dramaSummaryQuery(projectId), enabled: open });
    const rows = useMemo(
        () =>
            (summary.data?.episodes ?? [])
                .filter((row) => row.id !== episodeId)
                .sort((left, right) => left.number - right.number)
                .map((row) => ({ row, ...episodeMergeAvailability(row) })),
        [summary.data, episodeId],
    );
    const usableIds = rows.filter((item) => item.usable).map((item) => item.row.id);
    const chosen = usableIds.filter((id) => picked.includes(id));
    const titleCardMs = titleCard && seconds ? Math.round(seconds * 1000) : null;
    return (
        <>
            <Button size="small" icon={<ListPlus />} aria-label="追加其他集" title="追加其他集" disabled={disabled} onClick={() => setOpen(true)}>
                <span className="cut-action-label">追加其他集</span>
            </Button>
            <AppModal
                open={open}
                title="追加其他集"
                okText={chosen.length ? `追加 ${chosen.length} 集` : "追加到时间线"}
                cancelText="取消"
                okButtonProps={{ disabled: !chosen.length || (titleCard && !titleCardMs) }}
                onCancel={() => setOpen(false)}
                onOk={() => {
                    setOpen(false);
                    setPicked([]);
                    onConfirm({ episodeIds: chosen, titleCardMs });
                }}
            >
                <div className="cut-episode-merge">
                    <p className="cut-episode-merge-hint">按集号顺序追加到当前时间线末尾。有成片的集追加成片，没有成片的集按分镜顺序追加已就绪的段视频，缺视频的段会跳过。追加后可撤销。</p>
                    {summary.isPending ? (
                        <p role="status">正在读取剧集…</p>
                    ) : summary.isError ? (
                        <p role="alert">
                            剧集读取失败。
                            <Button size="small" type="link" onClick={() => void summary.refetch()}>
                                重试
                            </Button>
                        </p>
                    ) : rows.length ? (
                        <>
                            <Checkbox
                                checked={usableIds.length > 0 && chosen.length === usableIds.length}
                                indeterminate={chosen.length > 0 && chosen.length < usableIds.length}
                                disabled={!usableIds.length}
                                onChange={(event) => setPicked(event.target.checked ? usableIds : [])}
                            >
                                全选可用剧集
                            </Checkbox>
                            <ul className="cut-episode-merge-list thin-scrollbar">
                                {rows.map(({ row, usable, label }) => (
                                    <li key={row.id}>
                                        <Checkbox checked={picked.includes(row.id)} disabled={!usable} onChange={(event) => setPicked((current) => (event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id)))}>
                                            <span className="cut-episode-merge-name">
                                                第 {row.number} 集 · {row.title}
                                            </span>
                                            <small>{label}</small>
                                        </Checkbox>
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : (
                        <p>本作品没有其他剧集。</p>
                    )}
                    <div className="cut-episode-merge-card">
                        <Checkbox checked={titleCard} onChange={(event) => setTitleCard(event.target.checked)}>
                            每集前插入黑底字卡（集号与标题）
                        </Checkbox>
                        {titleCard && (
                            <label>
                                时长（秒）
                                <InputNumber size="small" aria-label="字卡时长" min={0.5} max={10} step={0.5} value={seconds} onChange={setSeconds} />
                            </label>
                        )}
                    </div>
                </div>
            </AppModal>
        </>
    );
}

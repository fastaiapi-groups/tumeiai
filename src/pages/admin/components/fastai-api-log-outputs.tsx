// fastai: 请求明细详情里列出该请求生成的全部图片 / 视频，后端见 app/api_log_outputs_fastai.go。
import { useEffect, useId, useState } from "react";
import { Button, Skeleton } from "antd";
import { Download } from "lucide-react";
import { saveAs } from "file-saver";

import { MediaPreview } from "@/components/media-preview";
import { AdminModal } from "@/pages/admin/ui/overlays";
import { listAdminApiLogOutputsFastai, type ApiLogOutputMediaFastai } from "@/services/api/fastai-admin-api-log-outputs";
import type { ApiCallLog } from "@/services/api/auth";

const kindNames = { image: "图片", video: "视频" } as const;

export function FastaiApiLogOutputs({ log }: { log: ApiCallLog }) {
    const prefix = useId();
    const [outputs, setOutputs] = useState<ApiLogOutputMediaFastai[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [preview, setPreview] = useState<ApiLogOutputMediaFastai | null>(null);
    const eligible = Boolean(log.taskId) && (log.capability === "image" || log.capability === "video");

    useEffect(() => {
        if (!eligible) return;
        const controller = new AbortController();
        setLoading(true);
        setError("");
        setOutputs([]);
        void listAdminApiLogOutputsFastai(log.id, controller.signal)
            .then(setOutputs)
            .catch((reason) => !controller.signal.aborted && setError(reason instanceof Error ? reason.message : "读取生成结果失败"))
            .finally(() => !controller.signal.aborted && setLoading(false));
        return () => controller.abort();
    }, [eligible, log.id, log.taskStatus, log.mediaStage]);

    if (!eligible) return null;

    return (
        <section className="api-log-detail-section api-log-generation-section" aria-labelledby={`${prefix}-title`}>
            <div className="api-log-detail-section-heading">
                <div>
                    <div className="api-log-detail-eyebrow">GENERATED OUTPUT</div>
                    <h2 id={`${prefix}-title`}>生成结果</h2>
                </div>
                {outputs.length ? <span className="text-xs text-foreground/45">共 {outputs.length} 件</span> : null}
            </div>
            <div className="api-log-generation-body">
                {loading ? (
                    <Skeleton.Image active />
                ) : error ? (
                    <p className="api-log-generation-muted">{error}</p>
                ) : outputs.length ? (
                    <div className="api-log-generation-references">
                        {outputs.map((output) => (
                            <article key={`${output.index}:${output.url}`} className="api-log-generation-reference" aria-label={`结果 ${output.index + 1}`}>
                                <button type="button" className="api-log-generation-media api-log-generation-image" aria-label={`查看结果 ${output.index + 1}（${kindNames[output.kind]}）`} onClick={() => setPreview(output)}>
                                    <MediaPreview src={output.url} kind={output.kind} alt={`结果 ${output.index + 1}`} loading="lazy" className="size-full object-contain" fallbackLabel="结果读取失败，素材可能已删除" />
                                </button>
                                <div className="api-log-generation-reference-meta">
                                    <span className="api-log-generation-reference-label">
                                        {kindNames[output.kind]} {output.index + 1}
                                    </span>
                                    <Button type="link" size="small" icon={<Download className="size-3.5" />} onClick={() => downloadOutput(output)}>
                                        下载
                                    </Button>
                                </div>
                            </article>
                        ))}
                    </div>
                ) : (
                    <p className="api-log-generation-muted">{log.taskStatus === "failed" ? "该任务没有成功保存的生成结果" : "暂无生成结果"}</p>
                )}
            </div>
            <AdminModal
                title={preview ? `${kindNames[preview.kind]} ${preview.index + 1}` : "生成结果"}
                open={Boolean(preview)}
                width="min(1000px, 92vw)"
                onCancel={() => setPreview(null)}
                footer={
                    preview ? (
                        <Button icon={<Download className="size-4" />} onClick={() => downloadOutput(preview)}>
                            下载原文件
                        </Button>
                    ) : null
                }
            >
                {preview ? (
                    <MediaPreview
                        src={preview.url}
                        kind={preview.kind}
                        alt={`结果 ${preview.index + 1}`}
                        controls={preview.kind === "video"}
                        className="max-h-[72vh] w-full bg-black object-contain"
                        fallbackClassName="min-h-[360px] rounded-lg bg-black/90 text-white/55"
                    />
                ) : null}
            </AdminModal>
        </section>
    );
}

function downloadOutput(output: ApiLogOutputMediaFastai) {
    saveAs(output.url, `api-call-${output.kind}-${output.index + 1}.${output.kind === "video" ? "mp4" : "png"}`);
}

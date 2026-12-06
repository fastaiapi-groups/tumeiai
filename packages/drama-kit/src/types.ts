/** drama 服务接口的数据类型（字段和 drama 页面模板用的一致；只列出共享组件用到的部分）。 */

export type DramaRedirect = { redirect: string; msg: string };

export type DramaProject = { id: string; title: string; form?: string; model?: string; created_at?: string };

export type DramaJob = {
    id: string;
    kind: string;
    project_id: string | null;
    status: "queued" | "running" | "succeeded" | "failed" | "canceled" | string;
    progress: number;
    message: string;
    error?: string | null;
    created_at?: string;
    finished_at?: string | null;
};

export type RepaintStatus = "importing" | "ready" | "generating" | "needs_review" | "failed" | string;

/** 重绘作品的状态（drama 的 work/style-transfer/project.json + can_generate）。 */
export type RepaintState = {
    status?: RepaintStatus;
    title?: string;
    duration?: number;
    instruction?: string;
    error?: string;
    analysis?: unknown;
    protocol?: string;
    can_generate?: boolean;
    output_rel?: string;
    comparison_rel?: string;
};

export type RepaintView = {
    p: DramaProject | null;
    current: RepaintState | null;
    source_url?: string | null;
    style_url?: string | null;
    output_url?: string | null;
    error?: string;
    msg?: string;
};

export type RepaintNewView = { default_instruction: string };

export type RepaintCreateInput = {
    source: Blob;
    style?: Blob | null;
    title?: string;
    /** 从原片开头起转绘的秒数，(0, 120]，默认 20。 */
    duration?: number;
    instruction: string;
    /** 理解原片用的模型（需能看懂视频）；不传时用 drama 服务的默认模型。 */
    model?: string;
};

export const REPAINT_STATUS_LABEL: Record<string, string> = {
    importing: "正在准备素材",
    ready: "素材已准备，待提交重绘",
    generating: "正在重绘",
    needs_review: "已生成，待核对",
    failed: "任务失败",
};

export function isActiveJob(job: DramaJob): boolean {
    return job.status === "queued" || job.status === "running";
}

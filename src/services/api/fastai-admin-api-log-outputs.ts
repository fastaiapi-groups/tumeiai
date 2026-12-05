// fastai: 请求明细里管理员查看全部生成结果，后端见 app/api_log_outputs_fastai.go。
import { http } from "./request";

export type ApiLogOutputMediaFastai = { index: number; kind: "image" | "video"; url: string };

export async function listAdminApiLogOutputsFastai(logId: string, signal?: AbortSignal) {
    const result = await http.get<{ outputs: ApiLogOutputMediaFastai[] }>(`/admin/api-logs/${encodeURIComponent(logId)}/outputs`, { signal });
    return result.outputs || [];
}

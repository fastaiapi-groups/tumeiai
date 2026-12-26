// fastai: 管理员查看所有人的项目（后端 internal/handler/admin_view_fastai.go）。
import { http } from "./request";

export type AdminProjectModule = "redraw" | "manju-batch" | "drama";

export type AdminProjectRow = {
    id: string;
    title: string;
    status: string;
    step: string;
    ownerId: string;
    ownerName: string;
    ownerEmail: string;
    createdAt: string;
    updatedAt: string;
};

export function listAllProjectsForAdmin(module: AdminProjectModule, query: string, page: number, pageSize: number, signal?: AbortSignal) {
    return http.get<{ items: AdminProjectRow[]; total: number }>("/admin/fastai/all-projects", { params: { module, q: query || undefined, page, pageSize }, signal });
}

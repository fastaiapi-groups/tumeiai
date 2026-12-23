import type { FastaiDefaultVideoModel } from "@/lib/default-video-model-fastai";
import { http } from "@/services/api/request";

export function getFastaiDefaultVideoModel() {
    return http.get<FastaiDefaultVideoModel>("/admin/default-video-model");
}

export function saveFastaiDefaultVideoModel(model: string) {
    return http.put<FastaiDefaultVideoModel>("/admin/default-video-model", { model });
}

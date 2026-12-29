import { http } from "@/services/api/request";

export type FastaiMidjourneyTranslateModel = { model: string };

export function getFastaiMidjourneyTranslateModel() {
    return http.get<FastaiMidjourneyTranslateModel>("/admin/midjourney-translate-model");
}

export function saveFastaiMidjourneyTranslateModel(model: string) {
    return http.put<FastaiMidjourneyTranslateModel>("/admin/midjourney-translate-model", { model });
}

// fastai: native —— 哪些提交会让服务器读取素材原件，以及请求里引用了哪些素材（纯函数，便于单测）。

const RESOURCE_ID = /[0-9a-f]{32}/gi;
const RESOURCE_PATTERN = /resource:([0-9a-f]{32})|\/resources\/([0-9a-f]{32})\/file/gi;
// 直接写素材 ID 的字段：resourceId、sampleResourceId、resourceIds……（内嵌 JSON 字符串里的引号带反斜杠）。
const RESOURCE_FIELD = /resourceIds?\\*"\s*:\s*(?:\\*"([0-9a-f]{32})\\*"|\[([^\]]*)\])/gi;

// 会让服务器读取素材原件的提交接口：生成任务、重试、工作台、高清放大、创作流程、Agent、电商、短剧、转绘与方舟认证。
const STAGE_PATHS = [
    /^\/(?:teams\/[^/]+\/workspace\/)?tasks$/,
    /^\/(?:teams\/[^/]+\/workspace\/)?tasks\/[^/]+\/(?:retry|execute)$/,
    /^\/workbench\/tasks$/,
    /^\/upscale\/tasks$/,
    /^\/creation-runs(?:\/.*)?$/,
    /^\/agent\/(?:runs|sessions)(?:\/.*)?$/,
    /^\/ecommerce\/.+$/,
    /^\/dramas\/[^/]+\/(?:start|resegment|cast\/[^/]+\/(?:regenerate|image|voice)|episodes\/[^/]+\/(?:rescript|rewrite))$/,
    /^\/redraw\/.+$/,
    /^\/(?:admin\/)?ark-portraits\/groups\/[^/]+\/assets$/,
];
const TASK_RETRY_PATH = /^\/(?:teams\/[^/]+\/workspace\/)?tasks\/([^/]+)\/retry$/;

export function requiresStaging(path: string) {
    return STAGE_PATHS.some((pattern) => pattern.test(path));
}

/** 任务重试的请求体是空的，引用的素材要从原任务里找；不是重试时返回空串。 */
export function retriedTaskId(path: string) {
    const match = TASK_RETRY_PATH.exec(path);
    return match ? decodeURIComponent(match[1]) : "";
}

// 转绘重跑、重做和加工的请求里只有项目 ID，用到的素材要问服务器。只改文字、确认之类的请求不必等上传。
const REDRAW_PROJECT_PATH = /^\/redraw\/projects\/([^/]+)\/(run|resume|finish|erase-subtitles|voices\/extract|asr\/rerun|analysis\/retry|actions\/[^/]+|shots\/[^/]+\/(?:video|grid)\/redo|assets\/[^/]+\/image\/regenerate)$/;

/** 需要整个项目素材的转绘请求；加工成片只需要成片本身。 */
export function redrawStagingScope(path: string): { projectId: string; finalOnly: boolean } | null {
    const match = REDRAW_PROJECT_PATH.exec(path);
    return match ? { projectId: decodeURIComponent(match[1]), finalOnly: match[2] === "finish" } : null;
}

export function referencedResourceIds(data: unknown): string[] {
    if (data == null || data instanceof FormData || data instanceof Blob || data instanceof ArrayBuffer) return [];
    const text = typeof data === "string" ? data : JSON.stringify(data);
    const ids = new Set<string>();
    for (const match of text.matchAll(RESOURCE_PATTERN)) ids.add((match[1] || match[2]).toLowerCase());
    for (const match of text.matchAll(RESOURCE_FIELD)) {
        for (const [id] of (match[1] || match[2] || "").matchAll(RESOURCE_ID)) ids.add(id.toLowerCase());
    }
    return [...ids];
}

// fastai: 把生成失败的原始报错归类成用户能照着做的原因，不透露供应商、渠道、密钥、余额或机器信息。
// 与后端 backend/internal/app/public_error_fastai.go 保持同一套规则和文案；
// 后端已在出口处理过一次，这里兜底浏览器里缓存的旧记录和前端直接拿到的报错。
export const PUBLIC_ERROR = {
    moderation: "内容未通过审核，请调整提示词或参考素材后重试。本次积分未扣除或已退还。",
    modelUnavailable: "该模型暂时不可用，请稍后重试或更换模型。",
    auth: "该模型暂时不可用，请稍后重试或更换模型；如使用自己的接口，请检查密钥和模型权限。",
    busy: "服务当前繁忙，请稍后重试。",
    timeout: "生成超时，请稍后重试。",
    costUncertain: "模型响应超时（524），任务可能仍在处理，可能已经产生费用。请勿立即重试，先到任务中心查看结果。",
    resultMissing: "作品已生成但没有取到结果，请勿重复提交，先尝试重新获取结果。",
    resultDownload: "作品已生成但下载失败，请先尝试重新获取结果。",
    tooHeavy: "分辨率、时长或参考图数量超出模型上限，请降低后重试。",
    imageTooLarge: "参考图片超过模型支持的大小限制，请压缩图片后重试。",
    aspectRatio: "当前模型不支持所选画面比例，请更换比例后重试。",
    imageSize: "当前模型不支持所选图片尺寸，请更换尺寸后重试。",
    voice: "所选音色不可用，请更换音色后重试。",
    reference: "参考素材读取失败，请重新上传后重试。",
    render: "视频合成失败，请重试。",
    generic: "生成失败，请稍后重试或更换模型。",
} as const;

const UPSTREAM_MARKER = "；上游：";
const WRAPPER = /^声明式协议任务失败（任务 [^）]*）：/;
const POLICY_KIND = /(?:生成的图片|该提示)可能违反了关于(.{2,40}?)的防护限制/;

// 顺序即优先级：先判断会影响重试和费用的状态，再判断用户能自己改的输入，最后才是服务侧故障。
const RULES: ReadonlyArray<readonly [RegExp, string]> = [
    [/上游网关超时（524）/, PUBLIC_ERROR.costUncertain],
    [/声明式协议已完成但没有返回(?:结果|媒体地址)/, PUBLIC_ERROR.resultMissing],
    [/声明式协议结果下载失败/, PUBLIC_ERROR.resultDownload],
    [/内容未通过(?:模型服务)?(?:安全)?审核|内容被上游安全审核拦截|内容不符合平台规范|防护限制|content_rejected|content policy|(?:prompt|image) unsafe|content not allowed|\bAuditFailed\b|HTTP 451/i, PUBLIC_ERROR.moderation],
    [/REMOTE_IMAGE_TOO_LARGE/i, PUBLIC_ERROR.imageTooLarge],
    [/request is too large to generate|out of GPU memory/i, PUBLIC_ERROR.tooHeavy],
    [/aspect_ratio must be/i, PUBLIC_ERROR.aspectRatio],
    [/unsupported image size/i, PUBLIC_ERROR.imageSize],
    [/voice not found|voice is not supported/i, PUBLIC_ERROR.voice],
    [/reference download HTTP|reference media could not be processed/i, PUBLIC_ERROR.reference],
    [/上游余额不足|模型服务余额不足|请检查渠道余额|insufficient_user_quota|quota to pre-consume/, PUBLIC_ERROR.modelUnavailable],
    [/servers? (?:are|is) currently overloaded|at capacity|(?:cpu|memory) overloaded|rate limited|服务繁忙|模型服务请求过于频繁|已暂时熔断/i, PUBLIC_ERROR.busy],
    [/上游：(?:service timeout|请求超时|error code: 504)/i, PUBLIC_ERROR.timeout],
    [/模型服务鉴权失败|^(?:status|HTTP) 40[13]$/i, PUBLIC_ERROR.auth],
    [/模型或模型接口不存在|model_not_found|model not found|无可用渠道|没有可用节点|模型不存在或未启用|模型当前不可用|模型通道暂不可用|GPU 镜像|镜像模板|显卡|结果交付审核|^(?:status|HTTP) 404$/i, PUBLIC_ERROR.modelUnavailable],
    [/^ffmpeg 渲染失败/, PUBLIC_ERROR.render],
];

// 供应商原因只有在不含内部信息时才转述给用户。
const INTERNAL_DETAIL = /上游|渠道|供应商|分组|节点|镜像|插件|plugin|密钥|api|接口|工单|兼容层|余额|积分|兑换|账号|gpu|channel_|result_delivery|https?:|\/v\d|[`{}<>]|@\d|[a-z0-9-]+\.[a-z]{2,}/i;
const DOMAIN = /\b(?:[a-z0-9-]+\.)+(?:com|cn|net|org|ai|io|lat|top|xyz|dev|app|cc|vip|site|cloud|tech|pro)\b(?::\d+)?/gi;
const CHANNEL_ID = /\bCHANNEL_\d+(?:::)?/g;

/** 返回归类后的文案；空字符串表示没有命中，由原有分类继续处理。 */
export function publicGenerationError(value: string) {
    const raw = value.trim();
    if (!raw || /sensitive_words_detected|内容审核未通过/i.test(raw)) return "";
    // 已经是归类后的文案（后端处理过）时原样返回。
    if ((Object.values(PUBLIC_ERROR) as string[]).includes(raw) || raw.startsWith("内容未通过审核：可能涉及")) return raw;
    const kind = raw.match(POLICY_KIND);
    if (kind) return `内容未通过审核：可能涉及${kind[1]}。请调整提示词或参考素材后重试，本次积分未扣除或已退还。`;
    for (const [pattern, message] of RULES) if (pattern.test(raw)) return message;
    const wrapper = raw.match(WRAPPER);
    if (wrapper) return publicDetail(raw.slice(wrapper[0].length)) || PUBLIC_ERROR.generic;
    if (raw.startsWith("模型服务返回失败，请检查请求内容或渠道配置")) return publicDetail(raw.split(UPSTREAM_MARKER)[1] || "") || PUBLIC_ERROR.generic;
    return "";
}

/** 只放行中文为主、不含内部信息的供应商说明，例如“首尾帧模式提示词过长，请精简后重试。” */
export function publicDetail(value: string) {
    const detail = value.trim();
    const han = detail.match(/\p{Script=Han}/gu)?.length || 0;
    return han < 6 || /[\r\n]/.test(detail) || INTERNAL_DETAIL.test(detail) ? "" : detail.length > 240 ? `${detail.slice(0, 240)}…` : detail;
}

/** 最后一道遮挡：没有命中归类的文字里也不能留下域名或渠道编号。 */
export function hidePublicErrorSource(value: string) {
    return value.replace(DOMAIN, "[地址已隐藏]").replace(CHANNEL_ID, "");
}

// fastai: 失败分析弹窗。先给原因和建议，再由用户确认是否采用优化后的提示词；不会自动重新生成。
import { useEffect, useMemo, useRef, useState } from "react";
import { App, Button, Input } from "antd";
import { LoaderCircle, RefreshCw, Sparkles, X } from "lucide-react";

import { FailureReferencePicker } from "@/components/feedback/failure-reference-picker-fastai";
import { AppModal } from "@/components/ui/product/app-modal";
import {
    canCondense,
    defaultRewriteMode,
    displayFailurePrompt,
    FAILURE_ANALYSIS_TOOL_NAME,
    failureAnalysisMessages,
    failureAnalysisTool,
    missingDialogueCount,
    missingPromptMarks,
    parseFailureAnalysis,
    REFERENCE_IMAGE_SAFE_LIMIT,
    restoreFailurePrompt,
    triageFailure,
    type FailureAnalysisRequest,
    type FailureAnalysisResult,
    type FailureRewriteMode,
} from "@/lib/failure-analysis-fastai";
import { droppedFileMentions, droppedReferenceImages, stillMentionedImages } from "@/lib/failure-reference-removal-fastai";
import { failureAnalysisTextModel } from "@/lib/failure-analysis-model-fastai";
import { generationErrorMessage } from "@/lib/generation-error";
import { requestToolResponse } from "@/services/api/image";
import { modelDisplayName, useEffectiveConfig } from "@/stores/use-config-store";
import { closeFailureAnalysis, rememberAdoptedPrompt, useFailureAnalysisStore, wasPromptAdopted } from "@/stores/use-failure-analysis-fastai";
import "./failure-analysis-fastai.css";

// AI 看不到参考素材，改完仍不过审时多半是素材的问题。
const MATERIAL_ADVICE = "应用后仍未通过审核时，检查参考素材的画面，换掉人物暴露、血腥或含真实人物的素材。";

type Phase = "idle" | "running" | "done" | "error";

export default function FailureAnalysisHost() {
    const request = useFailureAnalysisStore((state) => state.request);
    return request ? <FailureAnalysisDialog request={request} /> : null;
}

function FailureAnalysisDialog({ request }: { request: FailureAnalysisRequest }) {
    const { message } = App.useApp();
    const config = useEffectiveConfig();
    const analysisModel = failureAnalysisTextModel(config);
    const configRef = useRef(config);
    configRef.current = config;
    const triage = useMemo(() => triageFailure(request.error, request.referenceImageCount), [request.error, request.referenceImageCount]);
    const original = useMemo(() => displayFailurePrompt(request.prompt, request.references).trim(), [request.prompt, request.references]);
    const condensable = canCondense(original, triage);
    const repeated = useMemo(() => condensable && wasPromptAdopted(original), [condensable, original]);
    const firstMode = defaultRewriteMode(original, triage, repeated);
    const [mode, setMode] = useState<FailureRewriteMode>(firstMode);
    const [phase, setPhase] = useState<Phase>("idle");
    const [failure, setFailure] = useState("");
    const [result, setResult] = useState<FailureAnalysisResult | null>(null);
    const [draft, setDraft] = useState("");
    const [removed, setRemoved] = useState<number[]>([]);
    const [adopting, setAdopting] = useState(false);
    const [adoptError, setAdoptError] = useState("");
    const controllerRef = useRef<AbortController | null>(null);

    const analyze = async (nextMode: FailureRewriteMode) => {
        setMode(nextMode);
        const reason = triage?.reason || generationErrorMessage(request.error);
        const textModel = failureAnalysisTextModel(configRef.current);
        controllerRef.current?.abort();
        if (!textModel) {
            setPhase("error");
            setFailure("分析功能暂时不可用，请稍后重试。");
            return;
        }
        const controller = new AbortController();
        controllerRef.current = controller;
        setPhase("running");
        setFailure("");
        setAdoptError("");
        try {
            const response = await requestToolResponse(
                { ...configRef.current, model: textModel },
                failureAnalysisMessages(request, { reason, moderation: triage?.moderation }, nextMode),
                [failureAnalysisTool(original, nextMode)],
                { type: "function", name: FAILURE_ANALYSIS_TOOL_NAME },
                undefined,
                {
                    signal: controller.signal,
                },
            );
            if (controller.signal.aborted) return;
            const call = response.toolCalls.find((item) => item.function.name === FAILURE_ANALYSIS_TOOL_NAME);
            const parsed = parseFailureAnalysis(call?.function.arguments || response.content, original);
            if (!parsed) throw new Error("这次没有得到可用的分析结果，请重新分析。");
            setResult(parsed);
            setDraft(parsed.optimizedPrompt);
            // 只预先勾选，用户核对缩略图并点应用后才会移除。
            if (parsed.optimizedPrompt) {
                const dropped = droppedReferenceImages(original, parsed.optimizedPrompt, request.referenceImages || []);
                setRemoved((current) => {
                    const used = new Set(stillMentionedImages(parsed.optimizedPrompt, current));
                    return [...new Set([...current.filter((ordinal) => !used.has(ordinal)), ...dropped])].sort((left, right) => left - right);
                });
            }
            setPhase("done");
        } catch (error) {
            if (controller.signal.aborted) return;
            setFailure(generationErrorMessage(error));
            setPhase("error");
        }
    };

    // 服务或参数问题先给现成建议，不花文本模型的费用；用户仍想优化时再手动点。
    const autoAnalyze = Boolean(original) && (triage?.category === "prompt" || triage?.category === "unknown");
    const analyzeRef = useRef(analyze);
    analyzeRef.current = analyze;
    useEffect(() => {
        setResult(null);
        setDraft("");
        setRemoved([]);
        setAdoptError("");
        setPhase("idle");
        // 延后一拍，避免开发模式的双重挂载发出两次计费请求。
        const timer = autoAnalyze ? window.setTimeout(() => void analyzeRef.current(firstMode), 0) : undefined;
        return () => {
            window.clearTimeout(timer);
            controllerRef.current?.abort();
        };
    }, [request, autoAnalyze, firstMode]);

    const images = request.onAdopt ? request.referenceImages || [] : [];
    const overLimit = triage?.moderation ? Math.max(0, (request.referenceImageCount || 0) - REFERENCE_IMAGE_SAFE_LIMIT) : 0;
    const stillNeeded = images.length ? Math.max(0, overLimit - removed.length) : 0;
    // 只减图、不改提示词时沿用原文。
    const edited = result?.optimizedPrompt ? draft.trim() : original;
    const removedMarks = new Set(removed.map((ordinal) => `图片${ordinal}`));
    const missing = result?.optimizedPrompt ? missingPromptMarks(original, edited, request.references).filter((mark) => !removedMarks.has(mark.replace(/^@|\s/g, ""))) : [];
    const droppedFiles = result?.optimizedPrompt && images.length ? droppedFileMentions(original, edited) : [];
    const mentionedRemoved = stillMentionedImages(edited, removed);
    const missingDialogue = result?.optimizedPrompt ? missingDialogueCount(original, edited) : 0;
    const suggestions = [...(result?.suggestions.length ? result.suggestions : triage?.advice || []), ...(phase === "done" && triage?.moderation && !result?.refused && request.kind !== "text" ? [MATERIAL_ADVICE] : [])];
    const running = phase === "running";
    const noRewrite = phase === "done" && triage?.category === "prompt" && !result?.optimizedPrompt;
    const hasPrompt = phase === "done" && Boolean(result?.optimizedPrompt);
    const canAdopt = !running && !result?.refused && Boolean(request.onAdopt) && (hasPrompt || removed.length > 0);
    const showImages = !running && !result?.refused && images.length > 0 && (hasPrompt || overLimit > 0);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(edited);
            rememberAdoptedPrompt(edited);
            message.success("提示词已复制");
        } catch {
            message.error("复制失败，请手动选择文字复制");
        }
    };

    const adopt = async (regenerate: boolean) => {
        if (!request.onAdopt || !edited || adopting || stillNeeded) return;
        setAdopting(true);
        setAdoptError("");
        try {
            const problem = await request.onAdopt(restoreFailurePrompt(edited, request.references), { regenerate, ...(removed.length ? { removedReferences: removed } : {}) });
            if (problem) {
                setAdoptError(problem);
                return;
            }
            if (hasPrompt) rememberAdoptedPrompt(edited);
            closeFailureAnalysis();
        } catch (error) {
            setAdoptError(generationErrorMessage(error));
        } finally {
            setAdopting(false);
        }
    };

    return (
        <AppModal open flush centered footer={null} title={null} closable={false} onCancel={closeFailureAnalysis} maskClosable={!hasPrompt} width="min(720px, calc(100vw - 32px))">
            <div className="failure-analysis" data-canvas-no-zoom data-canvas-wheel-scroll>
                <header className="failure-analysis-header">
                    <h2>{triage?.category === "prompt" ? "AI 优化提示词" : "AI 分析失败原因"}</h2>
                    <Button type="text" size="small" icon={<X className="size-4" />} aria-label="关闭" onClick={closeFailureAnalysis} />
                </header>

                <div className="failure-analysis-body thin-scrollbar">
                    <section>
                        <h3>失败原因</h3>
                        <p>{triage?.reason}</p>
                    </section>

                    {running ? (
                        <p className="failure-analysis-running" role="status">
                            <LoaderCircle aria-hidden="true" className="animate-spin" />
                            {mode === "condense"
                                ? repeated
                                    ? "上次优化后仍未通过，正在整体精简提示词"
                                    : firstMode === "condense"
                                      ? "提示词较长，只换个别词通常仍不通过，正在整体精简提示词"
                                      : "正在整体精简提示词"
                                : triage?.moderation
                                  ? "正在逐句检查并优化提示词"
                                  : "正在分析提示词"}
                            ，{original.length > 1500 ? "内容较长，可能需要两三分钟" : "通常需要十几秒"}
                        </p>
                    ) : null}
                    {phase === "error" ? (
                        <p className="failure-analysis-error" role="alert">
                            分析没有完成：{failure}
                        </p>
                    ) : null}
                    {phase === "done" && result?.cause ? (
                        <section>
                            <h3>AI 判断</h3>
                            <p>{result.cause}</p>
                        </section>
                    ) : null}
                    {original ? (
                        <section>
                            <h3>原提示词</h3>
                            <pre className="failure-analysis-original">{original}</pre>
                        </section>
                    ) : null}

                    {hasPrompt ? (
                        <>
                            <section>
                                <h3 id="failure-analysis-optimized">优化后的提示词（可修改）</h3>
                                <Input.TextArea aria-labelledby="failure-analysis-optimized" value={draft} autoSize={{ minRows: 4, maxRows: 12 }} onChange={(event) => setDraft(event.target.value)} />
                                {missing.length ? (
                                    <p className="failure-analysis-error" role="alert">
                                        缺少原提示词里的 {missing.join("、")}，对应的素材或台词可能不会生效，请补回后再应用。
                                    </p>
                                ) : null}
                            </section>
                            {missingDialogue ? (
                                <p className="failure-analysis-error" role="alert">
                                    比原提示词少了 {missingDialogue} 句台词，请核对后再应用。
                                </p>
                            ) : null}
                            {result?.skipped ? <p className="failure-analysis-note">有 {result.skipped} 处修改没有在原提示词里找到对应位置，已跳过。</p> : null}
                            {result?.changes.length ? (
                                <section>
                                    <h3>改动说明</h3>
                                    <ul>
                                        {result.changes.map((item) => (
                                            <li key={item}>{item}</li>
                                        ))}
                                    </ul>
                                </section>
                            ) : null}
                        </>
                    ) : null}

                    {showImages ? (
                        <section>
                            <h3>移除不需要的参考图</h3>
                            <p className="failure-analysis-note">
                                {overLimit ? `至少移除 ${overLimit} 张，已选 ${removed.length} 张。` : removed.length ? `优化后的提示词不再用到下面勾选的图，已选 ${removed.length} 张，请核对。` : "需要时勾选，不勾选就全部保留。"}
                                应用后只从这次生成里移除，素材库里的原图不受影响，剩余图片会重新编号。
                            </p>
                            {droppedFiles.length ? <p className="failure-analysis-note">优化后不再提到 {droppedFiles.join("、")}，请对照缩略图勾选对应的图。</p> : null}
                            <FailureReferencePicker images={images} selected={removed} disabled={adopting} onChange={setRemoved} />
                            {mentionedRemoved.length ? (
                                <p className="failure-analysis-error" role="alert">
                                    提示词里还在使用 {mentionedRemoved.map((ordinal) => `@图片 ${ordinal}`).join("、")}，移除后这些引用会一起去掉，请确认。
                                </p>
                            ) : null}
                        </section>
                    ) : null}

                    {noRewrite ? (
                        <p className="failure-analysis-error" role="status">
                            {result?.refused ? "这段内容不允许生成，改写也无法通过，请更换内容。" : "这次没有给出优化后的提示词，可以重新分析一次。"}
                        </p>
                    ) : null}
                    {!running && suggestions.length ? (
                        <section>
                            <h3>建议</h3>
                            <ul>
                                {suggestions.map((item) => (
                                    <li key={item}>{item}</li>
                                ))}
                            </ul>
                        </section>
                    ) : null}
                </div>

                <footer className="failure-analysis-footer">
                    <p>
                        {adoptError ? (
                            <span className="failure-analysis-error" role="alert">
                                {adoptError}
                            </span>
                        ) : hasPrompt && request.adoptHint ? (
                            request.adoptHint
                        ) : (
                            `分析使用文本模型${analysisModel ? `「${modelDisplayName(config, analysisModel)}」` : ""}，按该模型价格计费`
                        )}
                    </p>
                    <div>
                        {!running && original ? (
                            <Button icon={phase === "idle" ? <Sparkles className="size-4" /> : <RefreshCw className="size-4" />} disabled={adopting} onClick={() => void analyze(mode)}>
                                {phase === "idle" ? "用 AI 分析提示词" : "重新分析"}
                            </Button>
                        ) : null}
                        {!running && condensable && phase !== "idle" && !result?.refused ? (
                            <Button disabled={adopting} onClick={() => void analyze(mode === "condense" ? "edit" : "condense")}>
                                {mode === "condense" ? "只改敏感内容" : "整体精简"}
                            </Button>
                        ) : null}
                        {hasPrompt && !request.onAdopt ? (
                            <Button type="primary" disabled={!edited} onClick={() => void copy()}>
                                复制提示词
                            </Button>
                        ) : null}
                        {canAdopt ? (
                            <>
                                <Button type={request.canRegenerate ? "default" : "primary"} disabled={!edited || adopting || stillNeeded > 0} onClick={() => void adopt(false)}>
                                    {stillNeeded ? `还需移除 ${stillNeeded} 张` : removed.length ? `移除 ${removed.length} 张图并应用` : request.adoptLabel || "仅应用提示词"}
                                </Button>
                                {request.canRegenerate ? (
                                    <Button type="primary" disabled={!edited || stillNeeded > 0} loading={adopting} onClick={() => void adopt(true)}>
                                        一键应用并重新生成
                                    </Button>
                                ) : null}
                            </>
                        ) : (
                            <Button onClick={closeFailureAnalysis}>关闭</Button>
                        )}
                    </div>
                </footer>
            </div>
        </AppModal>
    );
}

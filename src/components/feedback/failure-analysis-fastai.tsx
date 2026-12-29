// fastai: 失败分析弹窗。先给原因和建议，再由用户确认是否采用优化后的提示词；不会自动重新生成。
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { App, Button, Input } from "antd";
import { LoaderCircle, RefreshCw, RotateCcw, Sparkles, X } from "lucide-react";

import { PromptChangeList, PromptDiffText } from "@/components/feedback/failure-prompt-changes-fastai";
import { FailureReferencePicker } from "@/components/feedback/failure-reference-picker-fastai";
import { AppModal } from "@/components/ui/product/app-modal";
import {
    canCondense,
    condenseTarget,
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
import { diffPrompt } from "@/lib/failure-prompt-diff-fastai";
import { failureAnalysisTextModel } from "@/lib/failure-analysis-model-fastai";
import { generationErrorMessage } from "@/lib/generation-error";
import { requestToolResponse } from "@/services/api/image";
import { modelDisplayName, useEffectiveConfig } from "@/stores/use-config-store";
import { closeFailureAnalysis, rememberAdoptedPrompt, rememberRetriedFailure, useFailureAnalysisStore, wasFailureRetried, wasPromptAdopted } from "@/stores/use-failure-analysis-fastai";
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
    const original = useMemo(() => displayFailurePrompt(request.prompt, request.references).trim(), [request.prompt, request.references]);
    const triage = useMemo(() => triageFailure(request.error, request.referenceImageCount, original.length), [request.error, request.referenceImageCount, original.length]);
    const retried = useMemo(() => wasFailureRetried(request), [request]);
    // 原样重试成功率不低的失败，先建议重试，不急着花分析费用改提示词。
    const retryFirst = Boolean(triage?.retryFirst) && !retried;
    const condensable = canCondense(original, triage);
    const repeated = useMemo(() => condensable && wasPromptAdopted(original), [condensable, original]);
    const firstMode = defaultRewriteMode(original, triage, repeated);
    const [mode, setMode] = useState<FailureRewriteMode>(firstMode);
    const [phase, setPhase] = useState<Phase>("idle");
    const [failure, setFailure] = useState("");
    const [result, setResult] = useState<FailureAnalysisResult | null>(null);
    const [draft, setDraft] = useState("");
    const [editing, setEditing] = useState(false);
    const [retrying, setRetrying] = useState(false);
    const [removed, setRemoved] = useState<number[]>([]);
    const [adopting, setAdopting] = useState(false);
    const [adoptError, setAdoptError] = useState("");
    const controllerRef = useRef<AbortController | null>(null);

    // source 不传时改原提示词；精简没到位时把上一次的结果再压一遍。
    const analyze = async (nextMode: FailureRewriteMode, source = original) => {
        setMode(nextMode);
        setEditing(false);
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
                failureAnalysisMessages(source === original ? request : { ...request, prompt: source }, { ...triage, reason }, nextMode, original.length),
                [failureAnalysisTool(source, nextMode)],
                { type: "function", name: FAILURE_ANALYSIS_TOOL_NAME },
                undefined,
                {
                    signal: controller.signal,
                },
            );
            if (controller.signal.aborted) return;
            const call = response.toolCalls.find((item) => item.function.name === FAILURE_ANALYSIS_TOOL_NAME);
            const parsed = parseFailureAnalysis(call?.function.arguments || response.content, source, nextMode);
            if (!parsed) throw new Error("这次没有得到可用的分析结果，请重新分析。");
            // 继续精简没有给出更短的版本时，保留上一次的结果。
            if (source !== original && !parsed.optimizedPrompt) throw new Error("这次没有压得更短，可以手动删减，或再试一次。");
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
    const autoAnalyze = Boolean(original) && request.autoStart !== false && !retryFirst && (triage?.category === "prompt" || triage?.category === "unknown");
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
    const overLimit = triage?.moderation && triage.issue !== "audio" ? Math.max(0, (request.referenceImageCount || 0) - REFERENCE_IMAGE_SAFE_LIMIT) : 0;
    const stillNeeded = images.length ? Math.max(0, overLimit - removed.length) : 0;
    // 只减图、不改提示词时沿用原文。
    const edited = result?.optimizedPrompt ? draft.trim() : original;
    const removedMarks = new Set(removed.map((ordinal) => `图片${ordinal}`));
    const missing = result?.optimizedPrompt ? missingPromptMarks(original, edited, request.references).filter((mark) => !removedMarks.has(mark.replace(/^@|\s/g, ""))) : [];
    const droppedFiles = result?.optimizedPrompt && images.length ? droppedFileMentions(original, edited) : [];
    const mentionedRemoved = stillMentionedImages(edited, removed);
    const missingDialogue = result?.optimizedPrompt ? missingDialogueCount(original, edited) : 0;
    const deferredEdited = useDeferredValue(edited);
    const diff = useMemo(() => diffPrompt(original, deferredEdited), [original, deferredEdited]);
    const target = condenseTarget(original.length, triage);
    const hardLimit = triage?.issue === "too_long" ? triage.limitChars || 0 : 0;
    // 已经重试过或已经给出改法时，不再重复「先原样重新生成」。
    const advice = !triage ? [] : triage.retryFirst && (retried || phase === "done") ? (triage.category === "unknown" ? [] : triage.advice.slice(1)) : triage.advice;
    const suggestions = [
        ...(result?.suggestions.length ? result.suggestions : advice),
        ...(phase === "done" && triage?.moderation && triage.issue !== "audio" && triage.issue !== "image" && !result?.refused && request.kind !== "text" ? [MATERIAL_ADVICE] : []),
    ];
    const running = phase === "running";
    const noRewrite = phase === "done" && triage?.category === "prompt" && !result?.optimizedPrompt;
    const hasPrompt = phase === "done" && Boolean(result?.optimizedPrompt);
    const tooLong = hasPrompt && mode === "condense" && edited.length > target;
    const overHardLimit = hasPrompt && hardLimit > 0 && edited.length > hardLimit;
    const canRetry = !running && !hasPrompt && Boolean(triage?.retryFirst && request.onRetry);
    const canAdopt = !running && !result?.refused && Boolean(request.onAdopt) && (hasPrompt || removed.length > 0);
    const showImages = !running && !result?.refused && images.length > 0 && (hasPrompt || overLimit > 0 || triage?.issue === "image");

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
        if (!request.onAdopt || !edited || adopting || stillNeeded || overHardLimit) return;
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

    const retry = async () => {
        if (!request.onRetry || retrying) return;
        setRetrying(true);
        setAdoptError("");
        try {
            const problem = await request.onRetry();
            if (problem) {
                setAdoptError(problem);
                return;
            }
            rememberRetriedFailure(request);
            closeFailureAnalysis();
        } catch (error) {
            setAdoptError(generationErrorMessage(error));
        } finally {
            setRetrying(false);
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
                                    : triage?.issue === "too_long"
                                      ? "正在精简提示词，压到字数上限以内"
                                      : firstMode === "condense"
                                        ? "提示词较长，只换个别词通常仍不通过，正在整体精简提示词"
                                        : "正在整体精简提示词"
                                : mode === "dialogue"
                                  ? "正在逐句检查台词，画面和镜头不改"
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
                    {hasPrompt ? <PromptChangeList changes={diff.changes} condensed={mode === "condense"} lengths={[original.length, edited.length]} reasons={result?.reasons} /> : null}
                    {original ? (
                        <section>
                            <h3>原提示词</h3>
                            <pre className="failure-analysis-original">{original}</pre>
                        </section>
                    ) : null}

                    {hasPrompt ? (
                        <>
                            <section>
                                <div className="failure-analysis-view">
                                    <h3 id="failure-analysis-optimized">{editing ? "优化后的提示词（可修改）" : "优化后的提示词（划掉的是删除，下划线是新增）"}</h3>
                                    <Button size="small" onClick={() => setEditing((value) => !value)}>
                                        {editing ? "查看改动" : "修改内容"}
                                    </Button>
                                </div>
                                {editing ? (
                                    <Input.TextArea aria-labelledby="failure-analysis-optimized" value={draft} autoSize={{ minRows: 4, maxRows: 12 }} onChange={(event) => setDraft(event.target.value)} />
                                ) : (
                                    <PromptDiffText parts={diff.parts} labelledBy="failure-analysis-optimized" />
                                )}
                                {mode === "condense" || hardLimit ? (
                                    <p className={overHardLimit || tooLong ? "failure-analysis-error" : "failure-analysis-note"} role={overHardLimit || tooLong ? "alert" : undefined}>
                                        {original.length.toLocaleString("zh-CN")} 字精简到 {edited.length.toLocaleString("zh-CN")} 字。
                                        {overHardLimit
                                            ? `仍超过 ${hardLimit.toLocaleString("zh-CN")} 字的上限，提交会失败，请继续精简。`
                                            : tooLong
                                              ? `还没压到建议的 ${target.toLocaleString("zh-CN")} 字以内，${triage?.moderation ? "只精简一点常常仍不通过，" : ""}建议继续精简。`
                                              : ""}
                                    </p>
                                ) : null}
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
                            {result?.skipped ? (
                                <p className="failure-analysis-note">
                                    有 {result.skipped} 处修改{mode === "dialogue" ? "不在台词里，或没有找到对应位置" : "没有在原提示词里找到对应位置"}，已跳过。
                                </p>
                            ) : null}
                            {!result?.reasons && result?.changes.length ? (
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
                        {!running && original && triage?.issue !== "image" ? (
                            <Button icon={phase === "idle" ? <Sparkles className="size-4" /> : <RefreshCw className="size-4" />} disabled={adopting} onClick={() => void analyze(mode)}>
                                {phase !== "idle" ? "重新分析" : triage?.issue === "audio" ? "让 AI 改台词" : triage?.issue === "too_long" ? "让 AI 精简" : "用 AI 分析提示词"}
                            </Button>
                        ) : null}
                        {!running && tooLong ? (
                            <Button disabled={adopting} onClick={() => void analyze("condense", edited)}>
                                继续精简
                            </Button>
                        ) : null}
                        {!running && condensable && triage?.issue !== "too_long" && phase !== "idle" && !result?.refused ? (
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
                                <Button type={request.canRegenerate ? "default" : "primary"} disabled={!edited || adopting || stillNeeded > 0 || overHardLimit} onClick={() => void adopt(false)}>
                                    {stillNeeded ? `还需移除 ${stillNeeded} 张` : removed.length ? `移除 ${removed.length} 张图并应用` : request.adoptLabel || "仅应用提示词"}
                                </Button>
                                {request.canRegenerate ? (
                                    <Button type="primary" disabled={!edited || stillNeeded > 0 || overHardLimit} loading={adopting} onClick={() => void adopt(true)}>
                                        一键应用并重新生成
                                    </Button>
                                ) : null}
                            </>
                        ) : (
                            <Button onClick={closeFailureAnalysis}>关闭</Button>
                        )}
                        {canRetry ? (
                            <Button type={retryFirst ? "primary" : "default"} icon={<RotateCcw className="size-4" />} loading={retrying} onClick={() => void retry()}>
                                原样重新生成
                            </Button>
                        ) : null}
                    </div>
                </footer>
            </div>
        </AppModal>
    );
}

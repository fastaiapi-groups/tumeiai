// fastai: 失败分析弹窗。先给原因和建议，再由用户确认是否采用优化后的提示词；不会自动重新生成。
import { useEffect, useMemo, useRef, useState } from "react";
import { App, Button, Input } from "antd";
import { LoaderCircle, RefreshCw, Sparkles, X } from "lucide-react";

import { AppModal } from "@/components/ui/product/app-modal";
import {
    displayFailurePrompt,
    FAILURE_ANALYSIS_TOOL_NAME,
    failureAnalysisMessages,
    failureAnalysisTool,
    missingPromptMarks,
    parseFailureAnalysis,
    restoreFailurePrompt,
    triageFailure,
    type FailureAnalysisRequest,
    type FailureAnalysisResult,
} from "@/lib/failure-analysis-fastai";
import { failureAnalysisTextModel } from "@/lib/failure-analysis-model-fastai";
import { generationErrorMessage } from "@/lib/generation-error";
import { requestToolResponse } from "@/services/api/image";
import { modelDisplayName, useEffectiveConfig } from "@/stores/use-config-store";
import { closeFailureAnalysis, useFailureAnalysisStore } from "@/stores/use-failure-analysis-fastai";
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
    const triage = useMemo(() => triageFailure(request.error), [request.error]);
    const original = useMemo(() => displayFailurePrompt(request.prompt, request.references).trim(), [request.prompt, request.references]);
    const [phase, setPhase] = useState<Phase>("idle");
    const [failure, setFailure] = useState("");
    const [result, setResult] = useState<FailureAnalysisResult | null>(null);
    const [draft, setDraft] = useState("");
    const [adopting, setAdopting] = useState(false);
    const [adoptError, setAdoptError] = useState("");
    const controllerRef = useRef<AbortController | null>(null);

    const analyze = async () => {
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
                failureAnalysisMessages(request, { reason, moderation: triage?.moderation }),
                [failureAnalysisTool(original)],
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
        setAdoptError("");
        setPhase("idle");
        // 延后一拍，避免开发模式的双重挂载发出两次计费请求。
        const timer = autoAnalyze ? window.setTimeout(() => void analyzeRef.current(), 0) : undefined;
        return () => {
            window.clearTimeout(timer);
            controllerRef.current?.abort();
        };
    }, [request, autoAnalyze]);

    const edited = draft.trim();
    const missing = result?.optimizedPrompt ? missingPromptMarks(original, edited, request.references) : [];
    const suggestions = [...(result?.suggestions.length ? result.suggestions : triage?.advice || []), ...(phase === "done" && triage?.moderation && !result?.refused && request.kind !== "text" ? [MATERIAL_ADVICE] : [])];
    const running = phase === "running";
    const noRewrite = phase === "done" && triage?.category === "prompt" && !result?.optimizedPrompt;
    const hasPrompt = phase === "done" && Boolean(result?.optimizedPrompt);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(edited);
            message.success("提示词已复制");
        } catch {
            message.error("复制失败，请手动选择文字复制");
        }
    };

    const adopt = async (regenerate: boolean) => {
        if (!request.onAdopt || !edited || adopting) return;
        setAdopting(true);
        setAdoptError("");
        try {
            const problem = await request.onAdopt(restoreFailurePrompt(edited, request.references), { regenerate });
            if (problem) {
                setAdoptError(problem);
                return;
            }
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
                            {triage?.moderation ? "正在逐句检查并优化提示词" : "正在分析提示词"}，{original.length > 1500 ? "内容较长，可能需要一分钟左右" : "通常需要十几秒"}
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
                            <Button icon={phase === "idle" ? <Sparkles className="size-4" /> : <RefreshCw className="size-4" />} disabled={adopting} onClick={() => void analyze()}>
                                {phase === "idle" ? "用 AI 分析提示词" : "重新分析"}
                            </Button>
                        ) : null}
                        {hasPrompt && !request.onAdopt ? (
                            <Button type="primary" disabled={!edited} onClick={() => void copy()}>
                                复制提示词
                            </Button>
                        ) : null}
                        {hasPrompt && request.onAdopt ? (
                            <>
                                <Button type={request.canRegenerate ? "default" : "primary"} disabled={!edited || adopting} onClick={() => void adopt(false)}>
                                    {request.adoptLabel || "仅应用提示词"}
                                </Button>
                                {request.canRegenerate ? (
                                    <Button type="primary" disabled={!edited} loading={adopting} onClick={() => void adopt(true)}>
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

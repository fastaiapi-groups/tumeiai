import { App, Button, Checkbox, Input, Select } from "antd";
import { useRef, useState } from "react";
import { ModelPicker } from "@/components/model-picker";
import { AppModal } from "@/components/ui/product/app-modal/app-modal";
import { isGenerationTaskCancelled } from "@/services/api/generation-task";
import { selectableModelsByCapability, useEffectiveConfig } from "@/stores/use-config-store";
import { generatePromotionEmail, parsePromotionLinks, promotionStyles, promotionVideoNeedsImage, type PromotionStyle } from "./promotion-ai-generator";

type Props = { open: boolean; onClose: () => void; onGenerated: (result: { subject: string; html: string }) => void };

export function PromotionAiDialog({ open, onClose, onGenerated }: Props) {
    const { message } = App.useApp();
    const config = useEffectiveConfig();
    const [keywords, setKeywords] = useState("");
    const [style, setStyle] = useState<PromotionStyle>("intro");
    const [links, setLinks] = useState(`立即体验 ${window.location.origin}`);
    const [textModel, setTextModel] = useState(() => config.textModel || selectableModelsByCapability(config, "text")[0] || "");
    const [useImage, setUseImage] = useState(true);
    const [imageModel, setImageModel] = useState(() => config.imageModel || selectableModelsByCapability(config, "image")[0] || "");
    const [useVideo, setUseVideo] = useState(false);
    const [videoModel, setVideoModel] = useState(() => config.videoModel || selectableModelsByCapability(config, "video")[0] || "");
    const [stage, setStage] = useState("");
    const controller = useRef<AbortController | undefined>(undefined);
    const parsedLinks = parsePromotionLinks(links);
    const running = Boolean(stage);
    const videoNeedsImage = useVideo && Boolean(videoModel) && !useImage && promotionVideoNeedsImage(config, videoModel);

    const generate = async () => {
        const abort = new AbortController();
        controller.current = abort;
        setStage("准备中");
        try {
            const result = await generatePromotionEmail({
                keywords,
                style,
                links: parsedLinks,
                textModel,
                imageModel: useImage ? imageModel : undefined,
                videoModel: useVideo ? videoModel : undefined,
                config,
                signal: abort.signal,
                onStage: setStage,
            });
            onGenerated(result);
            void message.success("推广邮件已生成，请预览并发送测试邮件检查排版");
            onClose();
        } catch (error) {
            if (!isGenerationTaskCancelled(error, abort.signal)) void message.error(error instanceof Error ? error.message : "生成失败，请重试");
        } finally {
            setStage("");
            controller.current = undefined;
        }
    };

    return (
        <AppModal
            title="AI 生成推广邮件"
            open={open}
            maskClosable={!running}
            onCancel={() => {
                controller.current?.abort();
                onClose();
            }}
            footer={[
                <Button key="cancel" onClick={() => (running ? controller.current?.abort() : onClose())}>
                    {running ? "停止生成" : "取消"}
                </Button>,
                <Button key="ok" type="primary" loading={running} disabled={!keywords.trim() || !parsedLinks.length || !textModel || (useImage && !imageModel) || (useVideo && !videoModel) || videoNeedsImage} onClick={() => void generate()}>
                    {running ? stage : "生成"}
                </Button>,
            ]}
        >
            <div className="promotion-ai-form">
                <label className="promotion-field">
                    推广关键字
                    <Input.TextArea
                        aria-label="推广关键字"
                        rows={4}
                        maxLength={2000}
                        disabled={running}
                        value={keywords}
                        placeholder="例如：短剧制作、视频复刻上线、SD 2.0 每条 0.4 元、图片每张 3 厘"
                        onChange={(event) => setKeywords(event.target.value)}
                    />
                </label>
                <label className="promotion-field">
                    邮件风格
                    <Select aria-label="邮件风格" style={{ display: "flex", width: "100%" }} value={style} disabled={running} options={promotionStyles} onChange={setStyle} />
                </label>
                <label className="promotion-field">
                    推广链接（每行“名称 网址”，最多 4 个）
                    <Input.TextArea aria-label="推广链接" rows={3} disabled={running} value={links} placeholder={"设计 https://tumeiai.com\n接口 https://tumeiapi.com"} onChange={(event) => setLinks(event.target.value)} />
                </label>
                <p className="promotion-hint">已识别 {parsedLinks.length} 个链接。价格只写你在关键字里给出的数字，AI 不会自行编造。</p>
                <div className="promotion-field">
                    文本模型（写文案）
                    <ModelPicker config={config} value={textModel} capability="text" fullWidth variant="default" onChange={setTextModel} />
                </div>
                <div className="promotion-field">
                    <Checkbox checked={useImage} disabled={running} onChange={(event) => setUseImage(event.target.checked)}>
                        生成主视觉配图（图片模型）
                    </Checkbox>
                    {useImage && <ModelPicker config={config} value={imageModel} capability="image" fullWidth variant="default" onChange={setImageModel} />}
                </div>
                <div className="promotion-field">
                    <Checkbox checked={useVideo} disabled={running} onChange={(event) => setUseVideo(event.target.checked)}>
                        生成演示短视频（视频模型，邮件中以链接打开）
                    </Checkbox>
                    {useVideo && <ModelPicker config={config} value={videoModel} capability="video" fullWidth variant="default" onChange={setVideoModel} />}
                    {videoNeedsImage && (
                        <p role="alert" className="promotion-hint promotion-error">
                            该视频模型需要参考图，请同时勾选“生成主视觉配图”，或换一个支持文生视频的模型。
                        </p>
                    )}
                </div>
                <p className="promotion-hint">生成会按所选模型计费。多数邮箱不能直接播放视频，视频会以“观看演示视频”链接和配图呈现。</p>
            </div>
        </AppModal>
    );
}

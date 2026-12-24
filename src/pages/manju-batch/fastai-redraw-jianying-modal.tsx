// fastai: 把转绘成片导出成剪映草稿（逐镜头视频、字幕轨、单独声音轨、分集），批量转绘和转绘详情页共用。
import { App, Checkbox, Input, InputNumber, Radio, Select } from "antd";
import { useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { stageRedrawResources } from "@/services/fastai-native/bootstrap";
import { defaultJianyingDraftRoot, exportRedrawJianyingDraft, jianyingDraftRootProblem, savedJianyingDraftRoot, saveJianyingDraftRoot } from "@/services/drama-export";

import "./fastai-redraw-jianying-modal.css";

const CAPTIONS = [
    { value: "target", label: "成片台词字幕" },
    { value: "bilingual", label: "成片台词 + 原文（两条字幕轨）" },
    { value: "source", label: "原文校对字幕" },
    { value: "none", label: "不带字幕" },
];
const RATIOS = ["", "9:16", "16:9", "3:4", "4:3", "1:1"].map((value) => ({ value, label: value || "和成片一样" }));

export function FastaiRedrawJianyingModal({ projectId, title, precise = false, onClose }: { projectId: string; title: string; precise?: boolean; onClose: () => void }) {
    const { message } = App.useApp();
    const [root, setRoot] = useState(() => savedJianyingDraftRoot() || defaultJianyingDraftRoot());
    const [captions, setCaptions] = useState("target");
    const [separateAudio, setSeparateAudio] = useState(false);
    const [split, setSplit] = useState(false);
    const [seconds, setSeconds] = useState(60);
    const [draftName, setDraftName] = useState("");
    const [ratio, setRatio] = useState("");
    const problem = jianyingDraftRootProblem(root);
    const [preparing, setPreparing] = useState(false);
    const submit = async () => {
        saveJianyingDraftRoot(root);
        // 导出走表单提交，请求拦截器管不到，本机素材在这里补传。
        setPreparing(true);
        try {
            await stageRedrawResources(projectId);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "本机素材上传失败，请重试");
            return;
        } finally {
            setPreparing(false);
        }
        exportRedrawJianyingDraft(projectId, { draftRoot: root, captions, separateAudio, splitSeconds: split ? seconds : 0, draftName, ratio }, (text) => message.error(text));
        message.info("已开始打包，可在浏览器下载列表查看进度");
        onClose();
    };
    return (
        <AppModal open title={`导出剪映草稿：${title}`} okText="导出" cancelText="取消" okButtonProps={{ disabled: Boolean(problem), loading: preparing }} onOk={() => void submit()} onCancel={onClose}>
            <div className="fastai-redraw-jianying">
                <label>
                    <span>剪映草稿目录（剪映「全局设置 → 草稿位置」，下载后把压缩包解压到这里）</span>
                    <Input value={root} status={problem ? "warning" : undefined} onChange={(event) => setRoot(event.target.value)} />
                    {problem ? <small>{problem}</small> : null}
                </label>
                <label>
                    <span>草稿名（不填用项目名加时间）</span>
                    <Input value={draftName} maxLength={60} placeholder={title} onChange={(event) => setDraftName(event.target.value)} />
                </label>
                <label>
                    <span>草稿字幕</span>
                    <Select value={captions} options={CAPTIONS} onChange={setCaptions} />
                </label>
                <label>
                    <span>画布比例</span>
                    <Select value={ratio} options={RATIOS} onChange={setRatio} />
                </label>
                <Checkbox checked={precise || separateAudio} disabled={precise} onChange={(event) => setSeparateAudio(event.target.checked)}>
                    {precise ? "声音单独一条轨（成片用的是原片声音，固定单独一条）" : "声音单独一条轨"}
                </Checkbox>
                <Radio.Group
                    value={split}
                    onChange={(event) => setSplit(event.target.value)}
                    options={[
                        { value: false, label: "整合成一部" },
                        { value: true, label: "按时长自动分集" },
                    ]}
                />
                {split ? (
                    <label>
                        <span>每集大约多少秒（只在镜头之间切开，每集一份草稿）</span>
                        <InputNumber min={10} max={3600} value={seconds} onChange={(value) => setSeconds(value ?? 60)} />
                    </label>
                ) : null}
            </div>
        </AppModal>
    );
}

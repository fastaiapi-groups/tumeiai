// fastai: 在「完整视频提示词」的参考图带里直接添加参考图。
// 添加逻辑（项目资产窗口、素材库导入、上传）仍由上游 ReferenceBoard 负责，这里只发一个请求事件让它打开对应入口，
// 避免在提示词区复制一套上传与保存流程。
import { useEffect, useRef } from "react";
import { Dropdown } from "antd";
import { Film, Library, Plus, Upload } from "lucide-react";

import "./segment-add-reference-fastai.css";

export type ReferenceAddActionFastai = "menu" | "library" | "upload" | "frame";

const EVENT = "fastai:segment-reference-add";

type Detail = { segmentId: string; action: ReferenceAddActionFastai };

/** ReferenceBoard 订阅本段的添加请求；handlers 每次渲染更新，避免拿到旧闭包。 */
export function useReferenceAddRequestFastai(segmentId: string, handlers: Record<ReferenceAddActionFastai, () => void>) {
    const latest = useRef(handlers);
    latest.current = handlers;
    useEffect(() => {
        const listener = (event: Event) => {
            const detail = (event as CustomEvent<Detail>).detail;
            if (detail?.segmentId === segmentId) latest.current[detail.action]();
        };
        window.addEventListener(EVENT, listener);
        return () => window.removeEventListener(EVENT, listener);
    }, [segmentId]);
}

/** 参考图带末尾的「添加参考图」：项目资产（角色/环境/道具造型）、素材库或本地图片。 */
export function AddReferenceChipFastai({ segmentId, disabled }: { segmentId: string; disabled: boolean }) {
    const request = (action: ReferenceAddActionFastai) => window.dispatchEvent(new CustomEvent<Detail>(EVENT, { detail: { segmentId, action } }));
    return (
        <Dropdown
            disabled={disabled}
            trigger={["click"]}
            menu={{
                items: [
                    { key: "menu", icon: <Library className="size-3.5" />, label: "从项目资产选择（角色、造型、环境、道具）" },
                    { key: "library", icon: <Library className="size-3.5" />, label: "从素材库导入" },
                    { key: "upload", icon: <Upload className="size-3.5" />, label: "上传图片" },
                    { key: "frame", icon: <Film className="size-3.5" />, label: "从视频截取一帧" },
                ],
                onClick: ({ key }) => request(key as ReferenceAddActionFastai),
            }}
        >
            <button type="button" className="drama-sdx-prefix-ref drama-sdx-prefix-add-fastai" disabled={disabled} aria-label="添加参考图">
                <Plus className="size-3.5" />
                添加参考图
            </button>
        </Dropdown>
    );
}

// fastai: 转绘引擎的状态标签。没有颜色的状态（未开始、已跳过、已暂停等）不用 antd Tag：本项目主题下无色 Tag 是纯黑底。
import { Tag } from "antd";
import type { ReactNode } from "react";

import type { RedrawStatus, RedrawStepStatus } from "@/services/api/redraw-fastai";

import { redrawStatusColor } from "./fastai-redraw-shared";

export function RedrawStatusTag({ status, title, children }: { status: RedrawStatus | RedrawStepStatus; title?: string; children: ReactNode }) {
    const color = redrawStatusColor(status);
    if (!color)
        return (
            <span className="fastai-redraw-tag" title={title}>
                {children}
            </span>
        );
    return (
        <Tag color={color} title={title}>
            {children}
        </Tag>
    );
}

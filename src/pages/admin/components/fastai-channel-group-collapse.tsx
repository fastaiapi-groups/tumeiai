// fastai: 渠道页 Key 分组下的模型列表默认折叠，点标题左侧的箭头展开；按模型筛选时自动展开以便看到命中结果。
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import "./fastai-channel-group-collapse.css";

/** enabled 为 false（单渠道视图）时不折叠；forceOpen 为 true（正在筛选）时临时展开。 */
export function useFastaiGroupCollapsed(enabled: boolean, forceOpen: boolean) {
    const [collapsed, setCollapsed] = useState(true);
    return { collapsed: enabled && collapsed && !forceOpen, toggle: () => setCollapsed((value) => !value), toggleable: enabled && !forceOpen };
}

export function FastaiGroupCollapseToggle({ collapsed, onToggle, label }: { collapsed: boolean; onToggle: () => void; label: string }) {
    return (
        <button type="button" className="fastai-group-collapse-toggle" aria-expanded={!collapsed} aria-label={`${collapsed ? "展开" : "折叠"}${label}的模型列表`} title={collapsed ? "展开模型列表" : "折叠模型列表"} onClick={onToggle}>
            <ChevronRight className="size-4" aria-hidden data-expanded={!collapsed || undefined} />
        </button>
    );
}

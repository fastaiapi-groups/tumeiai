// fastai: 转绘项目名：点铅笔直接改，回车或移开焦点保存，Esc 放弃。
import { Input } from "antd";
import { Pencil } from "lucide-react";
import { useRef, useState } from "react";

import { renameRedrawProject } from "@/services/api/redraw-studio-fastai";

import type { RedrawPanelProps } from "./fastai-redraw-shared";

export function RedrawTitle({ project, act }: Omit<RedrawPanelProps, "busy">) {
    const [draft, setDraft] = useState<string | null>(null);
    const saving = useRef(false);
    const save = async () => {
        const title = draft?.trim() ?? "";
        if (draft === null || saving.current) return;
        if (!title || title === project.title) return setDraft(null);
        saving.current = true;
        if (await act(() => renameRedrawProject(project.id, title), "已改名")) setDraft(null);
        saving.current = false;
    };
    if (draft !== null) {
        return (
            <Input
                className="fastai-redraw-title-input"
                autoFocus
                aria-label="项目名"
                maxLength={120}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onPressEnter={() => void save()}
                onBlur={() => void save()}
                onKeyDown={(event) => event.key === "Escape" && setDraft(null)}
            />
        );
    }
    return (
        <h1 className="fastai-redraw-title">
            {project.title}
            <button type="button" aria-label="改项目名" title="改项目名" onClick={() => setDraft(project.title)}>
                <Pencil className="size-3.5" />
            </button>
        </h1>
    );
}

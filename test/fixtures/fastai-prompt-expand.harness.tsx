import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import type { CanvasResourceReference } from "../../src/lib/canvas/canvas-resource-references";

const dom = new Window({ url: "http://localhost/" });
for (const key of ["window", "document", "navigator", "Element", "Node", "HTMLElement", "HTMLTextAreaElement", "SVGElement", "ShadowRoot", "MutationObserver", "ResizeObserver"] as const) {
    Object.defineProperty(globalThis, key, { configurable: true, value: key === "window" ? dom : dom[key] });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, getComputedStyle: dom.getComputedStyle.bind(dom), requestAnimationFrame: dom.requestAnimationFrame.bind(dom), cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom) });
const { act, useState } = await import("react");
const { createRoot } = await import("react-dom/client");
const { FastaiPromptExpand } = await import("../../src/pages/workbench/fastai-prompt-expand");
const { setEditableSelection, serializeEditableValue } = await import("../../src/components/canvas/canvas-mention-editable");
afterAll(() => dom.happyDOM.abort());

const reference: CanvasResourceReference = { id: "image", nodeId: "image", kind: "image", label: "女主角", title: "女主角", active: true };
const menu = () => document.querySelector("[data-canvas-resource-mention-menu]");

test("放大编辑写回同一份描述，点素材插到光标处，Esc 只收起引用菜单", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    let latest = "";
    function Page() {
        const [value, setValue] = useState("看向 @");
        latest = value;
        return <FastaiPromptExpand value={value} references={[reference]} maxChars={8000} placeholder="" onChange={setValue} onSubmit={() => undefined} />;
    }
    try {
        await act(async () => root.render(<Page />));
        await act(async () => host.querySelector<HTMLButtonElement>(".fastai-prompt-expand-trigger")!.click());
        const editor = document.querySelector<HTMLElement>('.fastai-prompt-expand-body [role="textbox"]')!;
        editor.focus();
        setEditableSelection(editor, serializeEditableValue(editor).length);
        await act(async () => editor.dispatchEvent(new dom.KeyboardEvent("keyup", { key: "@", bubbles: true }) as unknown as Event));
        expect(menu()).not.toBeNull();
        await act(async () => editor.dispatchEvent(new dom.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }) as unknown as Event));
        await act(async () => editor.dispatchEvent(new dom.KeyboardEvent("keyup", { key: "Escape", bubbles: true }) as unknown as Event));
        expect(menu()).toBeNull();
        await act(async () => document.querySelector<HTMLButtonElement>(".fastai-prompt-expand-references button")!.click());
        expect(latest.trim()).toBe("看向 @女主角");
    } finally {
        await act(async () => root.unmount());
        host.remove();
    }
});

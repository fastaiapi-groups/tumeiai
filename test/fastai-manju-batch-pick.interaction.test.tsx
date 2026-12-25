import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
const originals = new Map<string, PropertyDescriptor | undefined>();
for (const [key, value] of Object.entries({
    window: dom,
    document: dom.document,
    navigator: dom.navigator,
    localStorage: dom.localStorage,
    HTMLElement: dom.HTMLElement,
    HTMLInputElement: dom.HTMLInputElement,
    HTMLTextAreaElement: dom.HTMLTextAreaElement,
    Document: dom.Document,
    DocumentFragment: dom.DocumentFragment,
    Event: dom.Event,
    MouseEvent: dom.MouseEvent,
    Element: dom.Element,
    Node: dom.Node,
    ShadowRoot: dom.ShadowRoot,
    SVGElement: dom.SVGElement,
    ResizeObserver: dom.ResizeObserver,
    getComputedStyle: dom.getComputedStyle.bind(dom),
    IS_REACT_ACT_ENVIRONMENT: true,
})) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
}
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { App } = await import("antd");
const { MemoryRouter } = await import("react-router");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { apiClient } = await import("../src/services/api/request");
const { default: FastaiManjuBatchPage } = await import("../src/pages/manju-batch/fastai-manju-batch-page");
const originalRequest = apiClient.request;
afterAll(() => {
    apiClient.request = originalRequest;
    dom.happyDOM.abort();
    for (const [key, descriptor] of originals) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
    }
});

test("批量转绘连续选视频都进列表，输入框清空不影响已选的文件", async () => {
    apiClient.request = (() => new Promise(() => {})) as typeof apiClient.request;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const client = new QueryClient();
    await act(async () =>
        root.render(
            <QueryClientProvider client={client}>
                <MemoryRouter>
                    <App>
                        <FastaiManjuBatchPage />
                    </App>
                </MemoryRouter>
            </QueryClientProvider>,
        ),
    );
    const input = host.querySelector<HTMLInputElement>('input[type="file"][multiple]')!;
    // 浏览器的 FileList 是活的：value 清空后，之前拿到的那份也变空。
    const live: File[] = [];
    Object.defineProperty(input, "files", { configurable: true, get: () => live });
    Object.defineProperty(input, "value", { configurable: true, get: () => "", set: () => void live.splice(0) });
    const pick = (...names: string[]) => {
        live.push(...names.map((name) => new File([name], name, { type: name.endsWith(".mp4") ? "video/mp4" : "text/plain", lastModified: 1 })));
        input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    await act(async () => {
        pick("第01集.mp4");
        pick("第02集.mp4", "说明.txt");
    });
    await act(async () => pick("第02集.mp4", "第03集.mp4"));
    const names = [...host.querySelectorAll(".fastai-manju-batch-files li")].map((row) => row.querySelector("span")!.textContent);
    expect(names).toEqual(["第01集.mp4", "第02集.mp4", "第03集.mp4"]);
    await act(async () => root.unmount());
    client.clear();
});

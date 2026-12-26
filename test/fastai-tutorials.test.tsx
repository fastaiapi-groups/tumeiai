import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";

import { FASTAI_TUTORIAL_GROUPS, FASTAI_TUTORIALS, fastaiTutorialVideo, formatTutorialTime } from "../src/pages/fastai-tutorials/fastai-tutorials";
import { FastaiTutorialPage, FastaiTutorialsIndexPage } from "../src/pages/fastai-tutorials/fastai-tutorials-pages";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));

function render(path: string) {
    const client = new QueryClient();
    clients.push(client);
    return renderToStaticMarkup(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route path="/tutorials" element={<FastaiTutorialsIndexPage />} />
                    <Route path="/tutorials/:slug" element={<FastaiTutorialPage />} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

test("列表页列出全部教程", () => {
    const html = render("/tutorials");
    for (const item of FASTAI_TUTORIALS) expect(html).toContain(`href="/tutorials/${item.slug}"`);
    expect(new Set(FASTAI_TUTORIALS.map((item) => item.group))).toEqual(new Set(FASTAI_TUTORIAL_GROUPS));
});

test("播放页在线播放对应视频，未知地址给出返回入口", () => {
    for (const item of FASTAI_TUTORIALS) expect(render(`/tutorials/${item.slug}`)).toContain(`src="${fastaiTutorialVideo(item.slug)}"`);
    expect(render("/tutorials/none")).toContain('href="/tutorials"');
});

test("章节从 0 开始、依次递增且不超过视频时长", () => {
    for (const { chapters, duration } of FASTAI_TUTORIALS) {
        expect(chapters[0][0]).toBe(0);
        chapters.forEach(([start], index) => expect(start).toBeLessThan(chapters[index + 1]?.[0] ?? duration));
    }
    expect(formatTutorialTime(65)).toBe("1:05");
});

test("「跳过选方向」不会自动出图，新建项目关闭自动出图", () => {
    const source = readFileSync(new URL("../src/pages/ecommerce/index.tsx", import.meta.url), "utf8");
    expect(source).toContain('action === "plan" ? startPlanning(true)');
    expect(source).toContain("autoStartRef.current = !reviewFirst && (");
    const newProject = source.slice(source.indexOf("const newProject = () => {"), source.indexOf("const onHistoryDeleted"));
    expect(newProject).toContain("setAutoGenerate(false);");
});

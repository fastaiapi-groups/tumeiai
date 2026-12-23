import { dirname, resolve } from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { homepageSEO, publicSiteConfig, publicSitePlugin } from "./seo/public-site";
import { PLATFORM_BRAND_ZH } from "./src/lib/platform-brand";

import { startupChunks } from "./build/startup-chunks";
import { resilientPreload } from "./build/resilient-preload";
import { inspirationContent } from "./build/inspiration-content";

const webDir = dirname(fileURLToPath(import.meta.url));
const appVersion = process.env.CANVAS_BUILD_VERSION?.trim() || readFileSync(resolve(webDir, "VERSION"), "utf8").trim();
const buildCommit = process.env.CANVAS_BUILD_COMMIT?.trim() || process.env.VITE_BUILD_COMMIT?.trim() || "unknown";
const buildTime = process.env.CANVAS_BUILD_TIME?.trim() || process.env.VITE_BUILD_TIME?.trim() || "unknown";
const appChangelog = readFileSync(resolve(webDir, "CHANGELOG.md"), "utf8");
const apiProxyTarget = process.env.VITE_API_PROXY_TARGET?.trim() || "http://127.0.0.1:8080";
const publicEnvironment = { ...loadEnv("production", webDir, "CANVAS_SEO_"), ...process.env };
const publicSite = publicSiteConfig({ ...publicEnvironment, CANVAS_SEO_SITE_NAME: publicEnvironment.CANVAS_SEO_SITE_URL ? PLATFORM_BRAND_ZH : undefined });
const publicSEO = publicSite ? homepageSEO(publicSite) : null;

export default defineConfig({
    plugins: [react(), publicSitePlugin(publicSite), resilientPreload(), startupChunks(), inspirationContent(webDir)],
    worker: { format: "es" },
    define: {
        __APP_VERSION__: JSON.stringify(appVersion),
        __APP_CHANGELOG__: JSON.stringify(appChangelog),
        "import.meta.env.VITE_APP_VERSION": JSON.stringify(appVersion),
        "import.meta.env.VITE_BUILD_COMMIT": JSON.stringify(buildCommit),
        "import.meta.env.VITE_BUILD_TIME": JSON.stringify(buildTime),
        "import.meta.env.VITE_PUBLIC_SITE_URL": JSON.stringify(publicSite?.origin || ""),
        "import.meta.env.VITE_PUBLIC_SITE_NAME": JSON.stringify(publicSite?.name || ""),
        "import.meta.env.VITE_PUBLIC_SITE_TITLE": JSON.stringify(publicSEO?.title || ""),
        "import.meta.env.VITE_PUBLIC_SITE_DESCRIPTION": JSON.stringify(publicSEO?.description || ""),
        "import.meta.env.VITE_PUBLIC_SITE_KEYWORDS": JSON.stringify(publicSEO?.keywords || ""),
    },
    server: {
        proxy: {
            // fastai: drama 子服务（drama-service，FastAPI）；生产由 nginx 同域转发
            "/api/drama": { target: process.env.DRAMA_PROXY_TARGET || "http://127.0.0.1:2002", changeOrigin: false, xfwd: true },
            "/api": { target: apiProxyTarget, changeOrigin: true, xfwd: true, ws: true },
            "/oauth/linuxdo/callback": { target: apiProxyTarget, changeOrigin: true, xfwd: true },
            "/oauth/google/callback": { target: apiProxyTarget, changeOrigin: true, xfwd: true },
            "/oauth/apple/callback": { target: apiProxyTarget, changeOrigin: true, xfwd: true },
        },
    },
    resolve: { alias: { "@": resolve(webDir, "src"), "@drama-kit": resolve(webDir, "packages/drama-kit/src") } }, // fastai: drama 共享包
    build: {
        rolldownOptions: {
            output: {
                strictExecutionOrder: true,
                codeSplitting: {
                    // Keep route-level lazy imports isolated. Recursively merging dependencies
                    // pulls unrelated pages into the initial modulepreload graph.
                    includeDependenciesRecursively: false,
                    minSize: 40 * 1024,
                    groups: [
                        {
                            // Shared interop helpers must not be emitted into a route entry:
                            // AntD would import that entry back and execute its bootstrap early.
                            name: "vendor-babel-runtime",
                            minSize: 0,
                            test: /node_modules[\\/]@babel[\\/]runtime[\\/]/,
                            priority: 40,
                        },
                        // fastai: 选择器预置的品牌 Logo 合成一个文件，不拆成十几个请求（清单见 src/lib/model-logo-bundled-fastai.ts）
                        { name: "model-logos-fastai", minSize: 0, test: /@lobehub[\\/]icons[\\/]es[\\/](?:AlibabaCloud|ByteDance|CherryStudio|Claude|DeepSeek|Gemini|Meta|Midjourney|Minimax|Moonshot|NanoBanana|OpenAI|Suno|XAI)[\\/]/, priority: 35 },
                        { name: "vendor-react", test: /node_modules[\\/](?:react(?:-dom|-router|-router-dom)?|scheduler|zustand|use-sync-external-store|@tanstack[\\/](?:query-core|react-query))[\\/]/, priority: 30 },
                        { name: "vendor-icons", test: /node_modules[\\/](?:lucide-react|@ant-design[\\/]icons)[\\/]/, priority: 20, entriesAware: true, entriesAwareMergeThreshold: 48 * 1024 },
                        { name: "vendor-antd", test: /node_modules[\\/](?:antd|@ant-design|@rc-component|rc-[^\\/]+|dayjs)[\\/]/, priority: 10, entriesAware: true, entriesAwareMergeThreshold: 80 * 1024 },
                    ],
                },
            },
        },
    },
});

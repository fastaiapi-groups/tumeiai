import { describe, expect, test } from "bun:test";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Window } from "happy-dom";

// antd 的 Drawer / Modal 焦点锁（useLockFocus）把锁栈放在 @rc-component/util 的模块级变量里。
// 依赖树里出现多份 util 时，抽屉和确认框各持一份栈、各挂一个 window focusin 监听，
// 互相把焦点拉回自己的容器，浏览器里表现为成串的 RangeError: Maximum call stack size exceeded。
const manifestPath = resolve(import.meta.dir, "../package.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const rootRequire = createRequire(manifestPath);

function resolveUtilFrom(parentPackageJson: string) {
    return createRequire(parentPackageJson).resolve("@rc-component/util/package.json");
}

describe("@rc-component/util 去重", () => {
    test("overrides 固定 util 版本，且整棵 antd 依赖树只解析出一份", () => {
        const pinned = manifest.overrides["@rc-component/util"];
        expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);

        const utilPaths = new Set<string>();
        const visited = new Set<string>();
        function walk(packageJsonPath: string) {
            if (visited.has(packageJsonPath)) return;
            visited.add(packageJsonPath);
            const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8"));
            const children = { ...pkg.dependencies, ...pkg.peerDependencies };
            for (const name of Object.keys(children)) {
                if (name === "@rc-component/util") {
                    utilPaths.add(resolveUtilFrom(packageJsonPath));
                } else if (name === "antd" || name.startsWith("@rc-component/") || name.startsWith("@ant-design/")) {
                    walk(createRequire(packageJsonPath).resolve(`${name}/package.json`));
                }
            }
        }
        walk(manifestPath);

        expect(visited.size).toBeGreaterThan(20);
        expect([...utilPaths]).toEqual([rootRequire.resolve("@rc-component/util/package.json")]);
        const installed = JSON.parse(readFileSync([...utilPaths][0], "utf8"));
        expect(installed.version).toBe(pinned);
    });

    test("确认框叠在抽屉上时，焦点锁不会来回抢焦点", () => {
        const browser = new Window();
        const keys = ["window", "document", "Element", "HTMLElement"] as const;
        const originals = new Map(keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
        const values = { window: browser, document: browser.document, Element: browser.Element, HTMLElement: browser.HTMLElement };
        for (const key of keys) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: values[key] });
        try {
            const focusModuleFor = (pkg: string) => {
                const parent = rootRequire.resolve(`@rc-component/${pkg}/package.json`);
                const utilDir = dirname(resolveUtilFrom(parent));
                return createRequire(parent)(resolve(utilDir, "lib/Dom/focus.js")) as { lockFocus: (element: HTMLElement, id: string) => () => void };
            };
            const drawerFocus = focusModuleFor("drawer");
            const dialogFocus = focusModuleFor("dialog");

            const container = (label: string) => {
                const box = browser.document.createElement("div");
                const button = browser.document.createElement("button");
                button.textContent = label;
                Object.defineProperty(button, "offsetParent", { value: browser.document.body });
                box.append(button);
                browser.document.body.append(box);
                return box as unknown as HTMLElement;
            };
            const drawer = container("drawer");
            const dialog = container("dialog");

            let focusins = 0;
            browser.addEventListener("focusin", () => {
                focusins += 1;
            });
            const unlockDrawer = drawerFocus.lockFocus(drawer, "history-drawer");
            const unlockDialog = dialogFocus.lockFocus(dialog, "delete-confirm");

            expect(browser.document.activeElement?.textContent).toBe("dialog");
            expect(focusins).toBeLessThan(5);
            unlockDialog();
            unlockDrawer();
        } finally {
            for (const [key, descriptor] of originals) {
                if (descriptor) Object.defineProperty(globalThis, key, descriptor);
                else delete (globalThis as Record<string, unknown>)[key];
            }
            browser.close();
        }
    });
});

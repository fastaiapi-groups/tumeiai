import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

// @ts-expect-error -- Node 原生 TypeScript 测试运行器需要保留扩展名。
import { adminViewUserFor, isAdminViewPath, isAdminViewQueryKey, joinUrlQuery, setAdminViewTarget, withAdminView } from "./fastai-admin-view.ts";

afterEach(() => setAdminViewTarget(null));

test("没有代看时地址和请求头都不变", () => {
    assert.equal(withAdminView("/api/resources/r1/file"), "/api/resources/r1/file");
    assert.equal(adminViewUserFor("admin"), "");
});

test("代看时素材地址带上账号，已有查询参数时用 & 连接", () => {
    setAdminViewTarget({ adminId: "admin", userId: "u 1", name: "河狸" });
    assert.equal(withAdminView("/api/resources/r1/file"), "/api/resources/r1/file?viewUser=u%201");
    assert.equal(joinUrlQuery(withAdminView("/api/resources/r1/file"), "variant=thumbnail"), "/api/resources/r1/file?viewUser=u%201&variant=thumbnail");
    assert.equal(withAdminView(""), "");
});

test("登录账号不是发起代看的管理员时不带请求头", () => {
    setAdminViewTarget({ adminId: "admin", userId: "u1", name: "河狸" });
    assert.equal(adminViewUserFor("admin"), "u1");
    assert.equal(adminViewUserFor("someone-else"), "");
});

test("只在三个模块的页面和缓存上生效", () => {
    for (const path of ["/redraw", "/redraw/abc", "/manju-batch", "/projects/p1/e/e1"]) assert.equal(isAdminViewPath(path), true, path);
    for (const path of ["/canvas/1", "/redraw-other", "/admin/settings/redraw-tasks"]) assert.equal(isAdminViewPath(path), false, path);
    assert.equal(isAdminViewQueryKey(["redraw-fastai", "projects"]), true);
    assert.equal(isAdminViewQueryKey(["manju-batch-fastai", "queue"]), true);
    assert.equal(isAdminViewQueryKey(["dramas"]), true);
    assert.equal(isAdminViewQueryKey(["fastai-admin-all-projects", "redraw"]), false);
    assert.equal(isAdminViewQueryKey([{ a: 1 }]), false);
});

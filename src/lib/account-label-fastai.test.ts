import assert from "node:assert/strict";
import test from "node:test";

import { accountDisplayNameFastai, maskEmailFastai } from "./account-label-fastai";

test("邮箱打码保留前三位和域名", () => {
    assert.equal(maskEmailFastai("webmaster@gmail.com"), "web***@gmail.com");
    assert.equal(maskEmailFastai("ab@qq.com"), "a***@qq.com");
});

test("有昵称只显示昵称", () => {
    assert.equal(accountDisplayNameFastai({ displayName: "小明", email: "webmaster@gmail.com", username: "webmaster" }), "小明");
});

test("没有昵称时显示打码邮箱", () => {
    assert.equal(accountDisplayNameFastai({ displayName: "", email: "webmaster@gmail.com", username: "webmaster" }), "web***@gmail.com");
    assert.equal(accountDisplayNameFastai({ displayName: "webmaster@gmail.com", username: "u1" }), "web***@gmail.com");
});

test("没有昵称和邮箱时退回用户名，形如邮箱的用户名也打码", () => {
    assert.equal(accountDisplayNameFastai({ displayName: "", username: "atom" }), "atom");
    assert.equal(accountDisplayNameFastai({ displayName: "", username: "webmaster@gmail.com" }), "web***@gmail.com");
});

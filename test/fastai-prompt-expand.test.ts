import { expect, test } from "bun:test";
import { resolve } from "node:path";

test("工作台画面描述放大编辑", () => {
    const result = Bun.spawnSync([process.execPath, "test", "./test/fixtures/fastai-prompt-expand.harness.tsx"], { cwd: resolve(import.meta.dir, ".."), timeout: 60000 });
    const output = new TextDecoder().decode(result.stdout) + new TextDecoder().decode(result.stderr);
    expect(result.exitCode, output).toBe(0);
}, 65000);

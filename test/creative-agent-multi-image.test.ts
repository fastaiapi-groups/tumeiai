import { expect, test } from "bun:test";
import { resolve } from "node:path";

test("创作智能体：多图结果默认第一张并保留其余为批次子节点", () => {
    const result = Bun.spawnSync([process.execPath, "test", "./test/fixtures/creative-agent-multi-image.harness.ts"], { cwd: resolve(import.meta.dir, ".."), timeout: 30000 });
    const output = new TextDecoder().decode(result.stdout) + new TextDecoder().decode(result.stderr);
    expect(result.exitCode, output).toBe(0);
    expect(output).toContain("1 pass");
    expect(output).toContain("0 fail");
}, 30000);

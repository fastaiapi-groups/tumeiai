import { describe, expect, test } from "bun:test";

import type { GenerationTask } from "@/services/api/task-center";
import { commerceChosenImage, commerceTaskImages } from "@/pages/ecommerce/task-output";

const task = (images: string[]) =>
    ({ id: "task-1", status: "succeeded", resultJson: JSON.stringify({ images: images.map((id) => ({ storageKey: `resource:${id}` })) }) }) as unknown as GenerationTask;

describe("ecommerce multi-image task output", () => {
    test("defaults to the first image", () => {
        expect(commerceChosenImage(task(["a", "b", "c", "d"]))?.storageKey).toBe("resource:a");
    });
    test("uses the chosen image when it belongs to the task", () => {
        expect(commerceChosenImage(task(["a", "b", "c", "d"]), "c")?.storageKey).toBe("resource:c");
    });
    test("falls back to the first image when the choice is from another task", () => {
        expect(commerceChosenImage(task(["a", "b"]), "old")?.storageKey).toBe("resource:a");
    });
    test("lists every image and tolerates unreadable results", () => {
        expect(commerceTaskImages(task(["a", "b", "c", "d"]))).toHaveLength(4);
        expect(commerceTaskImages({ id: "x", status: "succeeded" } as unknown as GenerationTask)).toEqual([]);
        expect(commerceChosenImage(undefined)).toBeUndefined();
    });
});

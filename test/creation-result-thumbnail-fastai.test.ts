import { expect, test } from "bun:test";
import { creationThumbnailPollFastai } from "@/pages/create/creation-result-thumbnail-fastai";

const now = Date.parse("2026-12-22T08:00:00Z");

test("fastai: ready thumbnail is shown and refreshed before it expires", () => {
    const poll = creationThumbnailPollFastai({ actualVariant: "thumbnail", url: "/api/public/resources/r1/file?variant=thumbnail", refreshAt: "2026-12-22T08:50:00Z" }, 0, now);
    expect(poll.url).toContain("variant=thumbnail");
    expect(poll.pending).toBe(false);
    expect(poll.delay).toBe(50 * 60_000);
});

test("fastai: pending thumbnail keeps the original and re-polls bypassing the cache", () => {
    const poll = creationThumbnailPollFastai({ actualVariant: "original", url: "/api/public/resources/r1/file?variant=original", refreshAt: "2026-12-22T08:00:01Z" }, 0, now);
    expect(poll.url).toBe("");
    expect(poll.pending).toBe(true);
    expect(poll.delay).toBe(2_000);
});

test("fastai: gives up polling when the thumbnail never becomes ready", () => {
    const poll = creationThumbnailPollFastai({ actualVariant: "original", url: "/x", refreshAt: "" }, 5, now);
    expect(poll).toEqual({ url: "", delay: null, pending: true });
});

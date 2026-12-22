import { expect, test } from "bun:test";
import { creationThumbnailPollFastai } from "@/pages/create/creation-result-thumbnail-fastai";

const now = Date.parse("2026-12-22T08:00:00Z");

test("fastai: ready thumbnail is shown and refreshed before it expires", () => {
    const poll = creationThumbnailPollFastai({ actualVariant: "thumbnail", url: "/api/public/resources/r1/file?variant=thumbnail", refreshAt: "2026-12-22T08:50:00Z" }, 0, now);
    expect(poll.display).toContain("variant=thumbnail");
    expect(poll.generating).toBe(false);
    expect(poll.delay).toBe(50 * 60_000);
});

test("fastai: generating thumbnail waits without loading the original and re-polls", () => {
    const poll = creationThumbnailPollFastai({ actualVariant: "original", url: "/x?variant=original", refreshAt: "2026-12-22T08:00:01Z", fallbackReason: "thumbnail_processing" }, 0, now);
    expect(poll).toEqual({ display: "", delay: 2_000, generating: true });
});

test("fastai: images without a thumbnail use the original right away", () => {
    for (const fallbackReason of ["thumbnail_not_needed", "thumbnail_failed", undefined]) {
        expect(creationThumbnailPollFastai({ actualVariant: "original", url: "/x", refreshAt: "", fallbackReason }, 0, now)).toEqual({ display: "original", delay: null, generating: false });
    }
});

test("fastai: gives up waiting when the thumbnail never becomes ready", () => {
    const poll = creationThumbnailPollFastai({ actualVariant: "original", url: "/x", refreshAt: "", fallbackReason: "thumbnail_queue_full" }, 5, now);
    expect(poll).toEqual({ display: "original", delay: null, generating: false });
});

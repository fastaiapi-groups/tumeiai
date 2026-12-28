import { expect, test } from "bun:test";

import { attachVideoSource, createLoadSlots } from "../src/lib/video-load-fastai";

test("load slots cap concurrency, skip cancelled jobs and hand freed slots to the next job", () => {
    const slots = createLoadSlots(2);
    const started: string[] = [];
    const stopped: string[] = [];
    const done: Record<string, () => void> = {};
    const add = (name: string) =>
        slots.request((finish) => {
            started.push(name);
            done[name] = finish;
            return () => stopped.push(name);
        });
    const cancelA = add("a");
    add("b");
    const cancelC = add("c");
    add("d");
    expect(started).toEqual(["a", "b"]);

    cancelC();
    cancelA();
    cancelA();
    expect(stopped).toEqual(["a"]);
    expect(started).toEqual(["a", "b", "d"]);

    add("e");
    done.b();
    done.b();
    expect(stopped).toEqual(["a", "b"]);
    expect(started).toEqual(["a", "b", "d", "e"]);
});

test("a job finishing synchronously is stopped and does not leak its slot", () => {
    const slots = createLoadSlots(1);
    let stops = 0;
    let next = false;
    slots.request((done) => {
        done();
        return () => stops++;
    });
    slots.request(() => {
        next = true;
        return () => undefined;
    });
    expect(stops).toBe(1);
    expect(next).toBe(true);
});

function fakeVideo() {
    const calls: string[] = [];
    const video = Object.assign(new EventTarget(), {
        src: "",
        currentTime: 0,
        play: () => (calls.push("play"), Promise.resolve()),
        pause: () => calls.push("pause"),
        removeAttribute: (name: string) => calls.push(`remove:${name}`),
        load: () => calls.push("load"),
    });
    return { calls, video: video as unknown as HTMLVideoElement };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("video source falls through distinct addresses, resumes position and reports failure once exhausted", async () => {
    const { video } = fakeVideo();
    const urls = ["signed", "signed", "private"];
    let failures = 0;
    attachVideoSource(video, async (attempt) => urls[attempt], { onFail: () => failures++ });
    await settle();
    expect(video.src).toBe("signed");

    video.currentTime = 12;
    video.dispatchEvent(new Event("error"));
    await settle();
    expect(video.src).toBe("private");
    video.currentTime = 0;
    video.dispatchEvent(new Event("loadedmetadata"));
    expect(video.currentTime).toBe(12);
    expect(failures).toBe(0);

    video.dispatchEvent(new Event("error"));
    await settle();
    expect(failures).toBe(1);
});

test("detaching aborts the download and ignores an address that resolves later", async () => {
    const { calls, video } = fakeVideo();
    let release!: (url: string) => void;
    const detach = attachVideoSource(video, () => new Promise((resolve) => (release = resolve)), { play: true });
    detach();
    release("late");
    await settle();
    expect(calls).toEqual(["pause", "remove:src", "load"]);
    expect(video.src).toBe("");
});

// fastai: 列表视频的加载控制。限制同时加载的数量，并在不需要时真正断开下载（pause 只停播放，浏览器会继续缓冲）。

export type LoadSlots = {
    /** 排队等一个名额；轮到时调用 start，start 返回停止函数。返回值用于取消（排队中移出队列，加载中停止并让出名额）。 */
    request: (start: (done: () => void) => () => void) => () => void;
};

type LoadJob = { start: (done: () => void) => () => void; stop?: () => void; state: "queued" | "active" | "finished" };

export function createLoadSlots(limit: number): LoadSlots {
    const queue: LoadJob[] = [];
    let active = 0;

    const finish = (job: LoadJob) => {
        if (job.state === "finished") return;
        const wasActive = job.state === "active";
        job.state = "finished";
        if (!wasActive) {
            queue.splice(queue.indexOf(job), 1);
            return;
        }
        job.stop?.();
        active -= 1;
        pump();
    };

    const pump = () => {
        while (active < limit && queue.length) {
            const job = queue.shift()!;
            job.state = "active";
            active += 1;
            const stop = job.start(() => finish(job));
            // start 里同步结束时 finish 还拿不到停止函数，在这里补上。
            if ((job.state as LoadJob["state"]) === "finished") stop();
            else job.stop = stop;
        }
    };

    return {
        request(start) {
            const job: LoadJob = { start, state: "queued" };
            queue.push(job);
            pump();
            return () => finish(job);
        },
    };
}

const MAX_SOURCE_ATTEMPTS = 3;

/**
 * 给播放器挂上地址，播放失败时按次序换下一个地址，全部失败才回调 onFail。
 * 返回的函数会清掉地址并重置播放器，正在进行的下载随之中断。
 */
export function attachVideoSource(video: HTMLVideoElement, resolve: (attempt: number) => Promise<string>, options: { play?: boolean; onFail?: () => void } = {}) {
    let closed = false;
    let attempt = 0;
    let current = "";

    const next = async () => {
        while (attempt < MAX_SOURCE_ATTEMPTS) {
            const url = await resolve(attempt++).catch(() => "");
            if (closed) return;
            if (!url || url === current) continue;
            const resumeAt = current ? video.currentTime : 0;
            current = url;
            if (resumeAt > 0) video.addEventListener("loadedmetadata", () => !closed && (video.currentTime = resumeAt), { once: true });
            video.src = url;
            if (options.play) void video.play().catch(() => undefined);
            return;
        }
        options.onFail?.();
    };
    const handleError = () => void next();

    video.addEventListener("error", handleError);
    void next();
    return () => {
        if (closed) return;
        closed = true;
        video.removeEventListener("error", handleError);
        video.pause();
        video.removeAttribute("src");
        video.load();
    };
}

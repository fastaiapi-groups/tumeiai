// fastai：视频教程列表页（/tutorials）与播放页（/tutorials/:slug）。游客可访问，在线观看。
import { ArrowRight, Play } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useParams } from "react-router";

import { PublicSiteLayout } from "@/pages/public-site/public-site-layout";

import { FASTAI_TUTORIAL_GROUPS, FASTAI_TUTORIALS, fastaiTutorialPoster, fastaiTutorialVideo, findFastaiTutorial, formatTutorialTime, type FastaiTutorial } from "./fastai-tutorials";
import "./fastai-tutorials.css";

export function FastaiTutorialsIndexPage() {
    return (
        <PublicSiteLayout title="视频教程">
            <p className="public-site-lead">跟着视频一步步操作，每一集讲清楚一个功能。打开就能看，不用登录。</p>
            {FASTAI_TUTORIAL_GROUPS.map((group) => (
                <section key={group} className="public-site-section" aria-label={group}>
                    <h2>{group}</h2>
                    <div className="fastai-tutorial-grid">
                        {FASTAI_TUTORIALS.filter((item) => item.group === group).map((item) => (
                            <Link key={item.slug} to={`/tutorials/${item.slug}`} className="fastai-tutorial-card">
                                <span className="fastai-tutorial-cover">
                                    <img src={fastaiTutorialPoster(item.slug)} alt="" width={1280} height={720} loading="lazy" />
                                    <span className="fastai-tutorial-play" aria-hidden>
                                        <Play />
                                    </span>
                                    <span className="fastai-tutorial-time">{formatTutorialTime(item.duration)}</span>
                                </span>
                                <strong>{item.title}</strong>
                                <span className="fastai-tutorial-summary">{item.summary}</span>
                            </Link>
                        ))}
                    </div>
                </section>
            ))}
        </PublicSiteLayout>
    );
}

export function FastaiTutorialPage() {
    const { slug } = useParams();
    const tutorial = findFastaiTutorial(slug);
    if (!tutorial) {
        return (
            <PublicSiteLayout title="没有找到这个教程">
                <p className="public-site-empty">教程可能已更换或下线。</p>
                <p>
                    <Link to="/tutorials">查看全部视频教程</Link>
                </p>
            </PublicSiteLayout>
        );
    }
    // 换一集时重建播放器，进度和出错提示都从头开始。
    return <TutorialPlayer key={tutorial.slug} tutorial={tutorial} />;
}

function TutorialPlayer({ tutorial }: { tutorial: FastaiTutorial }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [chapter, setChapter] = useState(0);
    const [failed, setFailed] = useState(false);

    const jump = (seconds: number, index: number) => {
        const video = videoRef.current;
        if (!video) return;
        video.currentTime = seconds;
        setChapter(index);
        // 浏览器拒绝自动播放时停在该章节，用户点播放即可。
        void video.play().catch(() => undefined);
        video.scrollIntoView({ block: "nearest" });
    };

    return (
        <PublicSiteLayout title={tutorial.title}>
            <div className="fastai-tutorial-layout">
                <div className="fastai-tutorial-main">
                    <video
                        ref={videoRef}
                        className="fastai-tutorial-video"
                        src={fastaiTutorialVideo(tutorial.slug)}
                        poster={fastaiTutorialPoster(tutorial.slug)}
                        controls
                        playsInline
                        preload="metadata"
                        aria-label={`${tutorial.title}视频教程`}
                        onTimeUpdate={(event) => {
                            const now = event.currentTarget.currentTime + 0.3;
                            setChapter(tutorial.chapters.findLastIndex(([start]) => start <= now));
                        }}
                        onLoadedMetadata={() => setFailed(false)}
                        onError={() => setFailed(true)}
                    />
                    {failed ? (
                        <p className="fastai-tutorial-error" role="alert">
                            视频没有加载出来，请检查网络。
                            <button
                                type="button"
                                onClick={() => {
                                    setFailed(false);
                                    videoRef.current?.load();
                                }}
                            >
                                重新加载
                            </button>
                        </p>
                    ) : null}
                    <div className="fastai-tutorial-intro">
                        <p>{tutorial.summary}</p>
                        <Link to={tutorial.action.to} className="fastai-tutorial-action">
                            {tutorial.action.label}
                            <ArrowRight aria-hidden />
                        </Link>
                    </div>
                </div>
                <section className="fastai-tutorial-chapters" aria-label="本集内容">
                    <h2>本集内容</h2>
                    <ol>
                        {tutorial.chapters.map(([start, title], index) => (
                            <li key={start}>
                                <button type="button" aria-current={index === chapter ? "true" : undefined} onClick={() => jump(start, index)}>
                                    <span>{formatTutorialTime(start)}</span>
                                    {title}
                                </button>
                            </li>
                        ))}
                    </ol>
                </section>
            </div>
            <section className="public-site-section" aria-label="其他教程">
                <h2>其他教程</h2>
                <ul className="fastai-tutorial-others">
                    {FASTAI_TUTORIALS.filter((item) => item.slug !== tutorial.slug).map((item) => (
                        <li key={item.slug}>
                            <Link to={`/tutorials/${item.slug}`}>
                                <Play aria-hidden />
                                {item.title}
                                <span>{formatTutorialTime(item.duration)}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </section>
        </PublicSiteLayout>
    );
}

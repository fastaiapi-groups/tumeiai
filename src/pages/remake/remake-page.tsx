/**
 * tumeiai: 视频复刻（drama 子服务：短剧解析 → 生成视频 / 导入漫剧 / 重绘）。原来用 iframe 嵌 drama.tumeiai.com，
 * 现在是本站原生页面：数据走同域 /api/drama/v1（nginx 转发到 drama 容器，带本站登录 Cookie），页面在 pages/remake/。
 */
import { Route, Routes } from "react-router";

import RemakeListPage from "./list-page";
import RemakeCanvasPage from "./canvas-page";
import RemakeManjuPage from "./manju-page";
import RemakeNewPage from "./new-page";
import RemakeOutputPage from "./output-page";
import RemakeProducePage from "./produce-page";
import RemakeProjectPage from "./project-page";
import RemakeRepaintPage from "./repaint-page";
import RemakeReplicatePage, { RemakeSourceReviewPage } from "./replicate-page";
import RemakeReviewPage from "./review-page";
import RemakeRunsPage from "./runs-page";
import RemakeSettingsPage from "./settings-page";
import RemakeTrashPage from "./trash-page";
import RemakeUnitPage from "./unit-page";

export default function RemakePage() {
    return (
        <div className="remake-root contents">
            <Routes>
                <Route index element={<RemakeListPage />} />
                <Route path="new" element={<RemakeNewPage />} />
                <Route path="trash" element={<RemakeTrashPage />} />
                <Route path="settings" element={<RemakeSettingsPage />} />
                <Route path="repaint" element={<RemakeRepaintPage />} />
                <Route path=":pid" element={<RemakeProjectPage />} />
                <Route path=":pid/repaint" element={<RemakeRepaintPage />} />
                <Route path=":pid/runs" element={<RemakeRunsPage />} />
                <Route path=":pid/units/:n" element={<RemakeUnitPage />} />
                <Route path=":pid/units/:n/review" element={<RemakeReviewPage />} />
                <Route path=":pid/units/:n/runs" element={<RemakeRunsPage />} />
                <Route path=":pid/output" element={<RemakeOutputPage />} />
                <Route path=":pid/produce" element={<RemakeProducePage />} />
                <Route path=":pid/manju" element={<RemakeManjuPage />} />
                <Route path=":pid/canvas" element={<RemakeCanvasPage />} />
                <Route path=":pid/replicate" element={<RemakeReplicatePage />} />
                <Route path=":pid/replicate/source-review" element={<RemakeSourceReviewPage />} />
                <Route path="*" element={<RemakeListPage />} />
            </Routes>
        </div>
    );
}

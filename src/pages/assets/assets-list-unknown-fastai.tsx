// fastai: 素材列表还没从服务器读到时的页面：读取中，或读取失败可重试；与「一个素材都没有」区分开。
import { Button } from "antd";

import { WorkspaceState } from "@/components/layout/workspace-state";

export function AssetsListUnknownState({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
    if (!failed) return <WorkspaceState icon="assets" compact title="正在读取素材…" description="网络较慢时可能要等一会儿。" />;
    return (
        <WorkspaceState
            icon="assets"
            kind="error"
            compact
            title="素材列表没有读取到"
            description="你的素材还在，只是这次没连上服务器。"
            action={
                <Button type="primary" onClick={onRetry}>
                    重试
                </Button>
            }
        />
    );
}

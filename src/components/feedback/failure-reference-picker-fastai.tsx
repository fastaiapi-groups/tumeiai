// fastai: 失败分析弹窗里的参考图勾选。只从这次生成里移除，不删除素材库里的原图。
import { useEffect, useState } from "react";
import { Checkbox } from "antd";

import type { FailureReferenceImage } from "@/lib/failure-reference-removal-fastai";
import { resolveWorkbenchResourceURL } from "@/services/api/workbench";

type Props = { images: FailureReferenceImage[]; selected: number[]; disabled?: boolean; onChange: (selected: number[]) => void };

export function FailureReferencePicker({ images, selected, disabled, onChange }: Props) {
    const toggle = (ordinal: number, checked: boolean) => onChange(checked ? [...selected, ordinal].sort((left, right) => left - right) : selected.filter((item) => item !== ordinal));
    return (
        <div className="failure-analysis-references" role="group" aria-label="选择要移除的参考图">
            {images.map((image) => (
                <div key={image.ordinal} className={selected.includes(image.ordinal) ? "failure-analysis-reference is-selected" : "failure-analysis-reference"}>
                    <ReferenceThumbnail image={image} />
                    <Checkbox checked={selected.includes(image.ordinal)} disabled={disabled} onChange={(event) => toggle(image.ordinal, event.target.checked)}>
                        图片 {image.ordinal}
                    </Checkbox>
                </div>
            ))}
        </div>
    );
}

function ReferenceThumbnail({ image }: { image: FailureReferenceImage }) {
    const [url, setUrl] = useState<string>();
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let active = true;
        setUrl(undefined);
        setFailed(false);
        resolveWorkbenchResourceURL(image.resourceId)
            .then((value) => active && (value ? setUrl(value) : setFailed(true)))
            .catch(() => active && setFailed(true));
        return () => {
            active = false;
        };
    }, [image.resourceId]);
    return url && !failed ? <img src={url} alt={`图片 ${image.ordinal}`} loading="lazy" onError={() => setFailed(true)} /> : <span className="failure-analysis-reference-empty">{failed ? "无法预览" : "加载中"}</span>;
}

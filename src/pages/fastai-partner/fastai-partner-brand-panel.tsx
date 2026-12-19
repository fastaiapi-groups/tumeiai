// fastai：品牌客户端——本商户名下产品的当前版本、更新说明、下载链接与下载页二维码。只读。
import { useQuery } from "@tanstack/react-query";
import { Button, QRCode, Skeleton } from "antd";
import { Download } from "lucide-react";

import { EmptyState } from "@/components/ui/product/empty-state";
import { clientAssetHref, clientAssetLabel, formatClientBytes } from "@/services/api/fastai-client-updates";
import { listPartnerProducts, type PartnerProduct } from "@/services/api/fastai-partner";

import { fastaiErrorText, formatFastaiDate } from "./fastai-partner-format";

/** 下载页地址：公开下载页按 product 参数只显示该品牌。 */
export function fastaiProductDownloadPage(productId: string) {
    return `${window.location.origin}/site/downloads?product=${encodeURIComponent(productId)}`;
}

export function FastaiPartnerBrandPanel() {
    const products = useQuery({ queryKey: ["fastai-partner", "products"], queryFn: listPartnerProducts });
    if (products.isPending) return <Skeleton active paragraph={{ rows: 4 }} />;
    if (products.error) return <p className="fastai-partner-muted">{fastaiErrorText(products.error, "读取品牌客户端失败")}</p>;
    if (!products.data?.length) return <EmptyState title="还没有品牌客户端" description="品牌客户端由平台创建并发布，开通后会显示在这里。" />;
    return (
        <div className="fastai-partner-products">
            {products.data.map((product) => (
                <ProductCard key={product.productId} product={product} />
            ))}
        </div>
    );
}

function ProductCard({ product }: { product: PartnerProduct }) {
    const release = product.current;
    const assets = (product.installer?.assets ?? []).filter((asset) => asset.platform !== "renderer");
    const page = fastaiProductDownloadPage(product.productId);
    return (
        <section className="fastai-partner-card" aria-label={product.name}>
            <div className="fastai-partner-product-body">
                <div>
                    <h3>{product.name}</h3>
                    <p>{product.productLineName}</p>
                    <p>
                        当前版本：{release ? `v${release.version}` : "尚未发布"}
                        {release?.published_at ? ` · ${formatFastaiDate(release.published_at)} 发布` : ""}
                        {release?.options.mandatory ? " · 强制更新" : ""}
                    </p>
                    {release?.notes ? <p className="fastai-partner-notes">{release.notes}</p> : null}
                </div>
                <QRCode value={page} size={96} bordered={false} aria-label={`${product.name} 下载页二维码`} />
            </div>
            {assets.length ? (
                <div className="fastai-partner-downloads">
                    {assets.map((asset) => (
                        <Button key={`${asset.platform}-${asset.arch}-${asset.sha256}`} size="small" icon={<Download className="size-3.5" />} href={clientAssetHref(asset)} target="_blank" rel="noreferrer">
                            {clientAssetLabel(asset)}
                            {asset.size_bytes ? ` · ${formatClientBytes(asset.size_bytes)}` : ""}
                        </Button>
                    ))}
                </div>
            ) : (
                <p>暂无安装包。</p>
            )}
            <p>
                下载页：
                <a href={page} target="_blank" rel="noreferrer">
                    {page}
                </a>
            </p>
        </section>
    );
}

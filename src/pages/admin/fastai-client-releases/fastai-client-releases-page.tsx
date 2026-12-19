// fastai：后台客户端发布——左侧管理产品线与品牌产品，右侧为所选产品的发布记录；支持按产品线批量建发布。
import { useQuery } from "@tanstack/react-query";
import { Button } from "antd";
import { KeyRound, Layers3, Pencil, Plus } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/ui/product/empty-state";
import { fastaiErrorText } from "@/pages/fastai-partner/fastai-partner-format";
import { listClientProducts, listProductLines, type ClientProduct, type ProductLine } from "@/services/api/fastai-client-updates";

import { AdminPageFrame } from "../components/admin-shell";
import { useFastaiApprovedMerchants } from "../fastai-partners/fastai-partners-page";
import { FastaiClientBatchReleaseModal } from "./fastai-client-batch-release-modal";
import { ClientProductModal, ProductLineModal, SigningKeysDrawer } from "./fastai-client-product-modals";
import { FastaiClientReleasePanel } from "./fastai-client-release-panel";
import "./fastai-client-releases.css";

const bySort = <T extends { sortOrder?: number; name: string }>(a: T, b: T) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name, "zh-CN");

export default function FastaiClientReleasesPage() {
    const lines = useQuery({ queryKey: ["fastai-admin", "client-lines"], queryFn: listProductLines });
    const products = useQuery({ queryKey: ["fastai-admin", "client-products"], queryFn: listClientProducts });
    const merchants = useFastaiApprovedMerchants();
    const [selectedId, setSelectedId] = useState("");
    const [lineModal, setLineModal] = useState<{ open: boolean; line: ProductLine | null }>({ open: false, line: null });
    const [productModal, setProductModal] = useState<{ open: boolean; product: ClientProduct | null; lineId?: string }>({ open: false, product: null });
    const [batchOpen, setBatchOpen] = useState(false);
    const [keysOpen, setKeysOpen] = useState(false);
    const lineList = [...(lines.data ?? [])].sort(bySort);
    const productList = [...(products.data ?? [])].sort(bySort);
    const selected = productList.find((product) => product.productId === selectedId) ?? null;
    const merchantName = (id: string | null) => (id ? (merchants.data?.find((item) => item.id === id)?.displayName ?? "商户") : "平台自营");
    const orphanProducts = productList.filter((product) => !lineList.some((line) => line.id === product.productLineId));

    return (
        <AdminPageFrame
            title="客户端发布"
            description="产品线、品牌产品与安装包发布"
            scroll
            actions={
                <div className="flex items-center gap-2">
                    <Button icon={<KeyRound className="size-3.5" />} onClick={() => setKeysOpen(true)}>
                        签名公钥
                    </Button>
                    <Button icon={<Layers3 className="size-3.5" />} disabled={!lineList.length} onClick={() => setBatchOpen(true)}>
                        批量发布
                    </Button>
                    <Button type="primary" icon={<Plus className="size-3.5" />} onClick={() => setLineModal({ open: true, line: null })}>
                        新建产品线
                    </Button>
                </div>
            }
        >
            <div className="fastai-client-releases">
                <aside className="fastai-client-catalog" aria-label="产品线与品牌产品">
                    {lines.error || products.error ? <p className="text-sm text-foreground/60">{fastaiErrorText(lines.error ?? products.error, "读取产品失败")}</p> : null}
                    {lines.isPending || products.isPending ? <p className="text-sm text-foreground/60">正在读取…</p> : null}
                    {!lines.isPending && !lineList.length ? <EmptyState size="compact" title="还没有产品线" description="先新建产品线，再在其下添加品牌产品。" /> : null}
                    {lineList.map((line) => (
                        <section key={line.id} className="fastai-client-line">
                            <header>
                                <strong>{line.name}</strong>
                                {line.enabled ? null : <span className="fastai-client-muted">已停用</span>}
                                <span className="flex-1" />
                                <Button size="small" type="text" aria-label={`编辑产品线 ${line.name}`} icon={<Pencil className="size-3.5" />} onClick={() => setLineModal({ open: true, line })} />
                                <Button size="small" type="text" aria-label={`在 ${line.name} 下新建产品`} icon={<Plus className="size-3.5" />} onClick={() => setProductModal({ open: true, product: null, lineId: line.id })} />
                            </header>
                            {productList
                                .filter((product) => product.productLineId === line.id)
                                .map((product) => (
                                    <ProductItem
                                        key={product.productId}
                                        product={product}
                                        owner={merchantName(product.ownerPartnerId)}
                                        selected={product.productId === selectedId}
                                        onSelect={() => setSelectedId(product.productId)}
                                        onEdit={() => setProductModal({ open: true, product })}
                                    />
                                ))}
                        </section>
                    ))}
                    {orphanProducts.length ? (
                        <section className="fastai-client-line">
                            <header>
                                <strong>未归属产品线</strong>
                            </header>
                            {orphanProducts.map((product) => (
                                <ProductItem
                                    key={product.productId}
                                    product={product}
                                    owner={merchantName(product.ownerPartnerId)}
                                    selected={product.productId === selectedId}
                                    onSelect={() => setSelectedId(product.productId)}
                                    onEdit={() => setProductModal({ open: true, product })}
                                />
                            ))}
                        </section>
                    ) : null}
                </aside>
                <div className="min-w-0">{selected ? <FastaiClientReleasePanel key={selected.productId} product={selected} /> : <EmptyState title="选择一个品牌产品" description="在左侧选择产品后查看和管理它的发布记录。" />}</div>
            </div>
            <ProductLineModal open={lineModal.open} line={lineModal.line} products={productList} onClose={() => setLineModal({ open: false, line: null })} />
            <ClientProductModal open={productModal.open} product={productModal.product} lines={lineList} merchants={merchants.data ?? []} defaultLineId={productModal.lineId} onClose={() => setProductModal({ open: false, product: null })} />
            <FastaiClientBatchReleaseModal open={batchOpen} lines={lineList} products={productList} onClose={() => setBatchOpen(false)} onCreated={(ids) => setSelectedId(ids[0] ?? selectedId)} />
            <SigningKeysDrawer open={keysOpen} onClose={() => setKeysOpen(false)} />
        </AdminPageFrame>
    );
}

function ProductItem({ product, owner, selected, onSelect, onEdit }: { product: ClientProduct; owner: string; selected: boolean; onSelect: () => void; onEdit: () => void }) {
    return (
        <div className="fastai-client-product">
            <button type="button" className="fastai-client-product-button" aria-pressed={selected} onClick={onSelect}>
                <span>{product.name}</span>
                <small>
                    {product.productId} · {owner}
                    {product.enabled ? "" : " · 已停用"}
                </small>
            </button>
            <Button size="small" type="text" aria-label={`编辑产品 ${product.name}`} icon={<Pencil className="size-3.5" />} onClick={onEdit} />
        </div>
    );
}

// fastai：按产品线批量建发布草稿——同一版本号、说明和必需平台，之后各品牌分别上传安装包和签名。
import { useQueryClient } from "@tanstack/react-query";
import { App, Checkbox, Form, Select } from "antd";
import { useMemo, useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { fastaiErrorText } from "@/pages/fastai-partner/fastai-partner-format";
import { createClientReleaseBatch, type ClientProduct, type ProductLine } from "@/services/api/fastai-client-updates";

import { ReleaseFields, type ReleaseFormValues } from "./fastai-client-release-panel";

export function FastaiClientBatchReleaseModal({ open, lines, products, onClose, onCreated }: { open: boolean; lines: ProductLine[]; products: ClientProduct[]; onClose: () => void; onCreated: (productIds: string[]) => void }) {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const [form] = Form.useForm<ReleaseFormValues>();
    const [lineId, setLineId] = useState("");
    const [selected, setSelected] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const lineProducts = products.filter((product) => product.productLineId === lineId && product.enabled);
    // 必需平台只能从所选品牌都允许的平台里选。
    const targets = useMemo(() => {
        const chosen = products.filter((product) => selected.includes(product.productId));
        if (!chosen.length) return [];
        return chosen[0].allowedTargets.filter((target) => chosen.every((product) => product.allowedTargets.includes(target)));
    }, [products, selected]);

    const choose = (ids: string[]) => {
        setSelected(ids);
        const chosen = products.filter((product) => ids.includes(product.productId));
        const common = chosen.length ? chosen[0].allowedTargets.filter((target) => chosen.every((product) => product.allowedTargets.includes(target))) : [];
        const current = (form.getFieldValue("required_targets") as string[] | undefined) ?? [];
        form.setFieldValue("required_targets", current.length ? current.filter((target) => common.includes(target)) : common);
    };

    const submit = async () => {
        if (!selected.length) {
            message.error("请至少选择一个品牌产品");
            return;
        }
        const values = await form.validateFields();
        setSubmitting(true);
        try {
            const created = await createClientReleaseBatch({ product_ids: selected, version: values.version.trim(), notes: values.notes?.trim() ?? "", required_targets: values.required_targets, options: { mandatory: Boolean(values.mandatory) } });
            message.success(`已为 ${created.length} 个品牌创建草稿，请分别上传安装包并签名`);
            for (const productId of selected) void queryClient.invalidateQueries({ queryKey: ["fastai-admin", "client-releases", productId] });
            onCreated(selected);
            onClose();
        } catch (error) {
            message.error(fastaiErrorText(error, "批量创建失败"));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AppModal
            title="批量发布"
            open={open}
            width={640}
            okText="创建草稿"
            cancelText="取消"
            confirmLoading={submitting}
            onOk={() => void submit()}
            onCancel={onClose}
            afterOpenChange={(visible) => {
                if (!visible) return;
                const first = lines[0]?.id ?? "";
                setLineId(first);
                setSelected([]);
                form.setFieldsValue({ version: "", notes: "", required_targets: [], mandatory: false });
            }}
        >
            <div className="mb-4 grid gap-3">
                <label className="grid gap-1 text-sm">
                    产品线
                    <Select
                        aria-label="产品线"
                        value={lineId || undefined}
                        onChange={(value) => {
                            setLineId(value);
                            choose([]);
                        }}
                        options={lines.map((line) => ({ value: line.id, label: line.name }))}
                    />
                </label>
                <div className="grid gap-1 text-sm">
                    <span>品牌产品</span>
                    {lineProducts.length ? (
                        <Checkbox.Group value={selected} onChange={(value) => choose(value as string[])} options={lineProducts.map((product) => ({ value: product.productId, label: product.name }))} />
                    ) : (
                        <span className="text-foreground/60">该产品线下没有启用的产品</span>
                    )}
                </div>
            </div>
            {selected.length ? null : <p className="mb-3 text-sm text-foreground/60">先选择品牌产品，必需平台从所选品牌都允许的平台中选择。</p>}
            <ReleaseFields targets={targets} form={form} />
        </AppModal>
    );
}

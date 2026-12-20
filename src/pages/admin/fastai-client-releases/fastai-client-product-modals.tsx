// fastai：产品线 / 品牌产品编辑弹窗与签名公钥抽屉。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, AutoComplete, Button, Checkbox, Form, Input, Radio, Select, Switch, Table, Tag } from "antd";
import { useState } from "react";

import { AppDrawer } from "@/components/ui/product/app-drawer";
import { AppModal } from "@/components/ui/product/app-modal";
import { fastaiErrorText, formatFastaiDate } from "@/pages/fastai-partner/fastai-partner-format";
import {
    CLIENT_TARGET_LABELS,
    CLIENT_TARGETS,
    createClientProduct,
    createClientSigningKey,
    createProductLine,
    listClientSigningKeys,
    updateClientProduct,
    updateProductLine,
    type ClientProduct,
    type ClientProductInput,
    type ClientSigningKey,
    type ProductLine,
    type ProductLineInput,
} from "@/services/api/fastai-client-updates";
import type { PartnerOption } from "@/services/api/fastai-partner";

export const CLIENT_TARGET_OPTIONS = CLIENT_TARGETS.map((value) => ({ value, label: `${CLIENT_TARGET_LABELS[value]}（${value}）` }));

export function ProductLineModal({ open, line, products, onClose }: { open: boolean; line: ProductLine | null; products: ClientProduct[]; onClose: () => void }) {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const [form] = Form.useForm<ProductLineInput>();
    const [submitting, setSubmitting] = useState(false);
    const submit = async () => {
        const values = await form.validateFields();
        setSubmitting(true);
        try {
            const input: ProductLineInput = {
                name: values.name.trim(),
                description: values.description?.trim() ?? "",
                defaultTargets: values.defaultTargets ?? [],
                defaultProductId: values.defaultProductId ?? "",
                enabled: values.enabled,
                sortOrder: line?.sortOrder,
            };
            if (line) await updateProductLine(line.id, input);
            else await createProductLine({ ...input, id: values.id?.trim() || undefined });
            message.success(line ? "产品线已更新" : "产品线已创建");
            void queryClient.invalidateQueries({ queryKey: ["fastai-admin", "client-lines"] });
            onClose();
        } catch (error) {
            message.error(fastaiErrorText(error, "保存失败"));
        } finally {
            setSubmitting(false);
        }
    };
    return (
        <AppModal
            title={line ? `编辑产品线 · ${line.name}` : "新建产品线"}
            open={open}
            okText="保存"
            cancelText="取消"
            confirmLoading={submitting}
            onOk={() => void submit()}
            onCancel={onClose}
            afterOpenChange={(visible) => visible && form.setFieldsValue(line ? { ...line, defaultProductId: line.defaultProductId || undefined } : { id: "", name: "", description: "", defaultTargets: [], defaultProductId: undefined, enabled: true })}
        >
            <Form form={form} layout="vertical">
                <Form.Item name="id" label="产品线 ID" extra={line ? "创建后不可修改" : "小写字母、数字和短横线，如 manju；留空由系统生成"} rules={[{ pattern: /^[a-z0-9][a-z0-9-]*$/, message: "只能使用小写字母、数字和短横线" }]}>
                    <Input disabled={Boolean(line)} maxLength={64} />
                </Form.Item>
                <Form.Item name="name" label="名称" rules={[{ required: true, whitespace: true, message: "请填写名称" }]}>
                    <Input maxLength={64} />
                </Form.Item>
                <Form.Item name="description" label="说明" extra="公开下载页上平台产品的默认描述">
                    <Input.TextArea maxLength={200} autoSize={{ minRows: 2, maxRows: 4 }} />
                </Form.Item>
                <Form.Item name="defaultProductId" label="下载页默认展示" extra="用户打开下载页默认看到这个平台自营产品；只有从代理域名访问或网址带代理参数时才换成代理的产品。">
                    <Select
                        allowClear
                        placeholder={line ? "未设置时取排序最前的平台自营产品" : "先保存产品线并添加产品"}
                        options={products
                            .filter((product) => line && product.productLineId === line.id && !product.ownerPartnerId)
                            .map((product) => ({ value: product.productId, label: `${product.name}（${product.productId}）${product.enabled ? "" : " · 已停用"}` }))}
                    />
                </Form.Item>
                <Form.Item name="defaultTargets" label="默认必需平台">
                    <Checkbox.Group options={CLIENT_TARGET_OPTIONS} />
                </Form.Item>
                <Form.Item name="enabled" label="启用" valuePropName="checked">
                    <Switch />
                </Form.Item>
            </Form>
        </AppModal>
    );
}

type ProductFormValues = Omit<ClientProductInput, "ownerPartnerId"> & { ownerPartnerId?: string };

export function ClientProductModal({ open, product, lines, merchants, defaultLineId, onClose }: { open: boolean; product: ClientProduct | null; lines: ProductLine[]; merchants: PartnerOption[]; defaultLineId?: string; onClose: () => void }) {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const [form] = Form.useForm<ProductFormValues>();
    const [submitting, setSubmitting] = useState(false);
    const keys = useQuery({ queryKey: ["fastai-admin", "client-keys"], queryFn: listClientSigningKeys, enabled: open });
    const submit = async () => {
        const values = await form.validateFields();
        setSubmitting(true);
        try {
            const input: ClientProductInput = {
                productId: values.productId.trim(),
                productLineId: values.productLineId,
                name: values.name.trim(),
                clientKey: values.clientKey?.trim() ?? "",
                appId: values.appId?.trim() ?? "",
                downloadSegment: values.downloadSegment.trim(),
                manifestSchema: values.manifestSchema,
                signingMode: values.signingMode,
                keyId: values.keyId?.trim() ?? "",
                assetBaseUrl: values.assetBaseUrl.trim(),
                ownerPartnerId: values.ownerPartnerId || null,
                description: values.description?.trim() ?? "",
                domains: values.domains ?? [],
                allowedTargets: values.allowedTargets ?? [],
                enabled: values.enabled,
                sortOrder: product?.sortOrder,
            };
            if (product) await updateClientProduct(product.productId, input);
            else await createClientProduct(input);
            message.success(product ? "产品已更新" : "产品已创建");
            void queryClient.invalidateQueries({ queryKey: ["fastai-admin", "client-products"] });
            onClose();
        } catch (error) {
            message.error(fastaiErrorText(error, "保存失败"));
        } finally {
            setSubmitting(false);
        }
    };
    const initial = (): ProductFormValues =>
        product
            ? { ...product, ownerPartnerId: product.ownerPartnerId ?? undefined }
            : {
                  productId: "",
                  productLineId: defaultLineId ?? lines[0]?.id ?? "",
                  name: "",
                  clientKey: "",
                  appId: "",
                  downloadSegment: "",
                  manifestSchema: 2,
                  signingMode: "server",
                  keyId: "",
                  assetBaseUrl: "",
                  ownerPartnerId: undefined,
                  description: "",
                  domains: [],
                  allowedTargets: lines.find((line) => line.id === (defaultLineId ?? lines[0]?.id))?.defaultTargets ?? [],
                  enabled: true,
              };
    return (
        <AppModal
            title={product ? `编辑产品 · ${product.name}` : "新建品牌产品"}
            open={open}
            width={640}
            okText="保存"
            cancelText="取消"
            confirmLoading={submitting}
            onOk={() => void submit()}
            onCancel={onClose}
            afterOpenChange={(visible) => visible && form.setFieldsValue(initial())}
        >
            <Form form={form} layout="vertical">
                <div className="grid grid-cols-2 gap-x-3">
                    <Form.Item name="productId" label="产品 ID" extra="客户端上报的 product_id，创建后不可修改" rules={[{ required: true, whitespace: true, message: "请填写产品 ID" }]}>
                        <Input disabled={Boolean(product)} maxLength={64} placeholder="如 xiaoxiao-manju" />
                    </Form.Item>
                    <Form.Item name="productLineId" label="产品线" rules={[{ required: true, message: "请选择产品线" }]}>
                        <Select options={lines.map((line) => ({ value: line.id, label: line.name }))} />
                    </Form.Item>
                    <Form.Item name="name" label="显示名" rules={[{ required: true, whitespace: true, message: "请填写显示名" }]}>
                        <Input maxLength={64} />
                    </Form.Item>
                    <Form.Item name="clientKey" label="品牌 key" extra="客户端 client 参数，可空">
                        <Input maxLength={64} />
                    </Form.Item>
                    <Form.Item name="appId" label="App ID">
                        <Input maxLength={128} />
                    </Form.Item>
                    <Form.Item name="downloadSegment" label="下载路径段" extra="/downloads/<段>/" rules={[{ required: true, whitespace: true, message: "请填写下载路径段" }]}>
                        <Input maxLength={64} />
                    </Form.Item>
                    <Form.Item name="manifestSchema" label="清单版本" extra="2 支持 app_id、强制更新与页面包">
                        <Radio.Group
                            optionType="button"
                            options={[
                                { value: 1, label: "1" },
                                { value: 2, label: "2" },
                            ]}
                        />
                    </Form.Item>
                    <Form.Item name="signingMode" label="签名方式">
                        <Radio.Group
                            optionType="button"
                            options={[
                                { value: "server", label: "服务端签名" },
                                { value: "offline", label: "离线签名" },
                            ]}
                        />
                    </Form.Item>
                    <Form.Item name="keyId" label="签名 key ID">
                        <AutoComplete options={(keys.data ?? []).map((key) => ({ value: key.keyId, label: `${key.keyId}${key.hasPrivateKey ? "" : "（仅公钥）"}` }))} maxLength={64} />
                    </Form.Item>
                    <Form.Item name="ownerPartnerId" label="归属商户" extra="留空表示平台自营">
                        <Select allowClear showSearch optionFilterProp="label" placeholder="平台自营" options={merchants.map((item) => ({ value: item.id, label: item.displayName }))} />
                    </Form.Item>
                </div>
                <Form.Item
                    name="assetBaseUrl"
                    label="安装包地址前缀"
                    extra="清单中下载地址的前缀，一般为 https://tumeiai.com/api/fastai/clients/downloads/<下载段>/。已签名清单依赖它，请勿随意修改。"
                    rules={[
                        { required: true, whitespace: true, message: "请填写地址前缀" },
                        { pattern: /^https?:\/\/.+\/$/, message: "需以 http(s):// 开头并以 / 结尾" },
                    ]}
                >
                    <Input maxLength={300} placeholder="https://tumeiai.com/api/fastai/clients/downloads/<下载段>/" />
                </Form.Item>
                <Form.Item name="description" label="下载页说明" extra="显示在公开下载页；留空时用产品线说明">
                    <Input.TextArea maxLength={300} autoSize={{ minRows: 2, maxRows: 4 }} />
                </Form.Item>
                <Form.Item name="domains" label="代理域名" extra="代理自己的下载页域名，只填主机名（如 download.example.com），回车添加。从这些域名访问下载页时展示本产品；也可以用 /site/downloads?product=产品 ID 的链接。">
                    <Select mode="tags" tokenSeparators={[",", " "]} open={false} placeholder="未绑定" />
                </Form.Item>
                <Form.Item name="allowedTargets" label="允许的平台" rules={[{ required: true, type: "array", min: 1, message: "至少选择一个平台" }]}>
                    <Checkbox.Group options={CLIENT_TARGET_OPTIONS} />
                </Form.Item>
                <Form.Item name="enabled" label="启用" valuePropName="checked">
                    <Switch />
                </Form.Item>
            </Form>
        </AppModal>
    );
}

export function SigningKeysDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const keys = useQuery({ queryKey: ["fastai-admin", "client-keys"], queryFn: listClientSigningKeys, enabled: open });
    const [form] = Form.useForm<{ keyId: string; publicKey: string }>();
    const [submitting, setSubmitting] = useState(false);
    const submit = async (values: { keyId: string; publicKey: string }) => {
        setSubmitting(true);
        try {
            await createClientSigningKey({ keyId: values.keyId.trim(), publicKey: values.publicKey.trim() });
            message.success("公钥已登记");
            form.resetFields();
            void queryClient.invalidateQueries({ queryKey: ["fastai-admin", "client-keys"] });
        } catch (error) {
            message.error(fastaiErrorText(error, "登记失败"));
        } finally {
            setSubmitting(false);
        }
    };
    return (
        <AppDrawer title="签名公钥" open={open} onClose={onClose} size={560}>
            <p className="mb-3 text-sm text-foreground/60">这里只登记公钥。服务端签名的私钥以文件方式挂载在服务器上，不经过网页。</p>
            <Table<ClientSigningKey>
                rowKey="keyId"
                size="small"
                loading={keys.isPending}
                dataSource={keys.data ?? []}
                pagination={false}
                locale={{ emptyText: "尚未登记公钥" }}
                columns={[
                    { title: "key ID", dataIndex: "keyId" },
                    { title: "私钥", dataIndex: "hasPrivateKey", render: (value: boolean) => (value ? <Tag color="green">服务器已配置</Tag> : <Tag>仅公钥（离线签名）</Tag>) },
                    { title: "登记时间", dataIndex: "createdAt", render: (value: string) => formatFastaiDate(value) },
                ]}
                expandable={{ expandedRowRender: (key) => <code className="break-all text-xs">{key.publicKey}</code> }}
            />
            <Form form={form} layout="vertical" className="mt-6" onFinish={(values) => void submit(values)}>
                <Form.Item name="keyId" label="key ID" rules={[{ required: true, whitespace: true, message: "请填写 key ID" }]}>
                    <Input maxLength={64} />
                </Form.Item>
                <Form.Item name="publicKey" label="公钥（base64）" rules={[{ required: true, whitespace: true, message: "请填写公钥" }]}>
                    <Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} />
                </Form.Item>
                <Button htmlType="submit" loading={submitting}>
                    登记公钥
                </Button>
            </Form>
        </AppDrawer>
    );
}

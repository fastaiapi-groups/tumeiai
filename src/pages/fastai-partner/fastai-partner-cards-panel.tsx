// fastai：卡密与设备表格。合作伙伴中心（商户 / 代理）与后台（管理员可代商户生成、解绑设备，其余只读）共用。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Form, Input, InputNumber, Popconfirm, Select, Switch, Table, Tag, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Download, Plus, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { startBrowserDownload } from "@/services/browser-download";
import { listClientProducts } from "@/services/api/fastai-client-updates";
import {
    createAdminPartnerCards,
    createPartnerCards,
    deletePartnerCard,
    exportPartnerCards,
    getPartnerSummary,
    LICENSE_CARD_STATUS_LABELS,
    listPartnerAgents,
    listPartnerCards,
    listPartnerProducts,
    updatePartnerCard,
    type CreateCardsInput,
    type LicenseCard,
    type LicenseCardStatus,
    type PartnerCardFilters,
    type PartnerOption,
    type UpdateCardInput,
} from "@/services/api/fastai-partner";

import { fastaiErrorText, formatFastaiDate } from "./fastai-partner-format";
import { FastaiUnbindDevicesModal } from "./fastai-partner-unbind-modal";
import "./fastai-partner.css";

export type PartnerCardsMode = "merchant" | "agent" | "admin";

const STATUS_COLORS: Record<LicenseCardStatus, string> = { valid: "green", expired: "default", disabled: "red" };
const UNASSIGNED = "unassigned";

export function FastaiPartnerCardsPanel({ mode, merchantOptions, brandProducts = false }: { mode: PartnerCardsMode; merchantOptions?: PartnerOption[]; brandProducts?: boolean }) {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [keyword, setKeyword] = useState("");
    const q = useDebouncedValue(keyword.trim());
    const [status, setStatus] = useState<LicenseCardStatus | "">("");
    const [sale, setSale] = useState<"sold" | "unsold" | "">("");
    const [agent, setAgent] = useState("");
    const [merchant, setMerchant] = useState("");
    const [createOpen, setCreateOpen] = useState(false);
    const [assignCard, setAssignCard] = useState<LicenseCard | null>(null);
    const [noteCard, setNoteCard] = useState<LicenseCard | null>(null);
    const [unbindCard, setUnbindCard] = useState<LicenseCard | null>(null);
    const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
    const [exporting, setExporting] = useState(false);
    const readOnly = mode === "admin";
    const filters: PartnerCardFilters = { q, status, sale, agent: readOnly ? undefined : agent, merchant: readOnly ? merchant : undefined };

    const summary = useQuery({ queryKey: ["fastai-partner", "summary", mode, merchant], queryFn: () => getPartnerSummary(readOnly ? merchant || undefined : undefined) });
    const cards = useQuery({ queryKey: ["fastai-partner", "cards", mode, filters, page, pageSize], queryFn: () => listPartnerCards({ ...filters, page, pageSize }) });
    const agents = useQuery({ queryKey: ["fastai-partner", "agents"], queryFn: listPartnerAgents, enabled: !readOnly });
    const products = useQuery({ queryKey: ["fastai-partner", "products"], queryFn: listPartnerProducts, enabled: mode === "merchant" && brandProducts });
    const adminProducts = useQuery({ queryKey: ["fastai-admin", "client-products", "card-options"], queryFn: listClientProducts, enabled: readOnly && createOpen });

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ["fastai-partner", "summary"] });
        void queryClient.invalidateQueries({ queryKey: ["fastai-partner", "cards"] });
        // 后台「合作伙伴」表里的卡密数量。
        if (readOnly) void queryClient.invalidateQueries({ queryKey: ["fastai-admin", "partners"] });
    };

    const mutate = async (card: LicenseCard, input: UpdateCardInput, done: string) => {
        if (busyIds.has(card.id)) return false;
        setBusyIds((current) => new Set(current).add(card.id));
        try {
            await updatePartnerCard(card.id, input);
            message.success(done);
            refresh();
            return true;
        } catch (error) {
            message.error(fastaiErrorText(error, "操作失败"));
            return false;
        } finally {
            setBusyIds((current) => {
                const next = new Set(current);
                next.delete(card.id);
                return next;
            });
        }
    };

    const remove = async (card: LicenseCard) => {
        try {
            await deletePartnerCard(card.id);
            message.success("卡密已删除");
            refresh();
        } catch (error) {
            message.error(fastaiErrorText(error, "删除失败"));
        }
    };

    const exportCSV = async () => {
        setExporting(true);
        try {
            const blob = await exportPartnerCards(filters);
            const href = URL.createObjectURL(blob);
            startBrowserDownload(href, `卡密-${new Date().toISOString().slice(0, 10)}.csv`);
            setTimeout(() => URL.revokeObjectURL(href), 10_000);
        } catch (error) {
            message.error(fastaiErrorText(error, "导出失败"));
        } finally {
            setExporting(false);
        }
    };

    const agentOptions = useMemo(() => (agents.data ?? []).map((item) => ({ value: item.id, label: item.displayName })), [agents.data]);

    const columns: ColumnsType<LicenseCard> = [
        {
            title: "卡密",
            dataIndex: "code",
            render: (code: string) => (
                <Typography.Text className="fastai-partner-code" copyable={{ text: code, tooltips: ["复制", "已复制"] }}>
                    {code}
                </Typography.Text>
            ),
        },
        ...(readOnly ? [{ title: "商户", dataIndex: "merchantName", render: (value: string) => value || "—" }] : []),
        { title: "产品", dataIndex: "product", render: (value: string) => value || "—" },
        { title: "有效期", dataIndex: "expiresAt", render: (value: number | null) => (value ? formatFastaiDate(value) : "永久") },
        {
            title: "状态",
            dataIndex: "status",
            render: (value: LicenseCardStatus) => <Tag color={STATUS_COLORS[value]}>{LICENSE_CARD_STATUS_LABELS[value] ?? value}</Tag>,
        },
        { title: "代理", dataIndex: "agentName", render: (value: string, card) => (card.agentId ? value || "—" : <span className="fastai-partner-muted">未分配</span>) },
        {
            title: "销售",
            dataIndex: "soldAt",
            render: (value: number | null) => (value ? <span title={formatFastaiDate(value, true)}>已售 · {formatFastaiDate(value)}</span> : <span className="fastai-partner-muted">未售</span>),
        },
        { title: "设备", key: "devices", render: (_, card) => `${card.usedDevices} / ${card.maxDevices}` },
        { title: "备注", dataIndex: "note", ellipsis: true, render: (value: string) => value || "—" },
    ];

    const unbindButton = (card: LicenseCard, disabled = false) => (
        <Button size="small" type="link" disabled={disabled || card.usedDevices === 0} title={card.usedDevices === 0 ? "还没有绑定电脑" : "客户换电脑时，解绑旧电脑"} onClick={() => setUnbindCard(card)}>
            解绑
        </Button>
    );
    if (readOnly) columns.push({ title: "操作", key: "actions", render: (_, card) => unbindButton(card) });
    if (!readOnly) {
        columns.push({
            title: "操作",
            key: "actions",
            render: (_, card) => {
                const busy = busyIds.has(card.id);
                return (
                    <div className="flex flex-wrap items-center gap-1">
                        {mode === "merchant" ? <Switch size="small" checked={card.enabled} loading={busy} aria-label={card.enabled ? "停用卡密" : "启用卡密"} onChange={(enabled) => void mutate(card, { enabled }, enabled ? "已启用" : "已停用")} /> : null}
                        <Button size="small" type="link" disabled={busy} aria-pressed={Boolean(card.soldAt)} onClick={() => void mutate(card, { sold: !card.soldAt }, card.soldAt ? "已改为未售" : "已标记售出")}>
                            {card.soldAt ? "取消售出" : "标记售出"}
                        </Button>
                        <Button size="small" type="link" disabled={busy} onClick={() => setAssignCard(card)}>
                            分配
                        </Button>
                        {mode === "merchant" ? (
                            <>
                                {unbindButton(card, busy)}
                                <Button size="small" type="link" disabled={busy} onClick={() => setNoteCard(card)}>
                                    备注
                                </Button>
                                <Popconfirm title="删除这张卡密？" description="删除后客户端校验立即失效，列表和导出中不再显示。" okText="删除" okButtonProps={{ danger: true }} cancelText="取消" onConfirm={() => remove(card)}>
                                    <Button size="small" type="link" danger disabled={busy}>
                                        删除
                                    </Button>
                                </Popconfirm>
                            </>
                        ) : null}
                    </div>
                );
            },
        });
    }

    const stat = summary.data;
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <section className="fastai-partner-stats" aria-label="卡密统计">
                <Stat label="卡密总数" value={stat?.total} />
                <Stat label="可售" value={stat?.available} />
                <Stat label="已售" value={stat?.sold} />
                <Stat label="已激活" value={stat?.activated} />
            </section>
            <div className="fastai-partner-toolbar">
                <Input allowClear prefix={<Search className="size-3.5" aria-hidden />} placeholder="搜索卡密或产品" aria-label="搜索卡密" value={keyword} onChange={(event) => (setKeyword(event.target.value), setPage(1))} />
                {readOnly ? (
                    <Select
                        className="min-w-40"
                        aria-label="按商户筛选"
                        value={merchant}
                        onChange={(value) => (setMerchant(value), setPage(1))}
                        options={[{ value: "", label: "全部商户" }, ...(merchantOptions ?? []).map((item) => ({ value: item.id, label: item.displayName }))]}
                        showSearch
                        optionFilterProp="label"
                    />
                ) : null}
                <Select
                    className="min-w-28"
                    aria-label="按状态筛选"
                    value={status}
                    onChange={(value) => (setStatus(value), setPage(1))}
                    options={[{ value: "", label: "全部状态" }, ...(Object.keys(LICENSE_CARD_STATUS_LABELS) as LicenseCardStatus[]).map((value) => ({ value, label: LICENSE_CARD_STATUS_LABELS[value] }))]}
                />
                <Select
                    className="min-w-28"
                    aria-label="按销售筛选"
                    value={sale}
                    onChange={(value) => (setSale(value), setPage(1))}
                    options={[
                        { value: "", label: "全部销售" },
                        { value: "sold", label: "已售" },
                        { value: "unsold", label: "未售" },
                    ]}
                />
                {!readOnly ? (
                    <Select
                        className="min-w-32"
                        aria-label="按代理筛选"
                        value={agent}
                        onChange={(value) => (setAgent(value), setPage(1))}
                        options={[{ value: "", label: "全部代理" }, { value: UNASSIGNED, label: "未分配" }, ...agentOptions]}
                        showSearch
                        optionFilterProp="label"
                    />
                ) : null}
                <span className="fastai-partner-toolbar-spacer" />
                <Button icon={<RefreshCw className="size-3.5" />} loading={cards.isFetching} onClick={refresh}>
                    刷新
                </Button>
                <Button icon={<Download className="size-3.5" />} loading={exporting} onClick={() => void exportCSV()}>
                    导出 CSV
                </Button>
                {mode !== "agent" ? (
                    <Button type="primary" icon={<Plus className="size-3.5" />} onClick={() => setCreateOpen(true)}>
                        生成卡密
                    </Button>
                ) : null}
            </div>
            {cards.error ? <p className="fastai-partner-muted">{fastaiErrorText(cards.error, "读取卡密失败")}</p> : null}
            <Table<LicenseCard>
                rowKey="id"
                size="middle"
                loading={cards.isPending}
                columns={columns}
                dataSource={cards.data?.items ?? []}
                scroll={{ x: "max-content" }}
                locale={{ emptyText: "暂无卡密" }}
                pagination={{
                    current: page,
                    pageSize,
                    total: cards.data?.total ?? 0,
                    showSizeChanger: true,
                    showTotal: (total) => `共 ${total} 张`,
                    onChange: (nextPage, nextSize) => {
                        setPage(nextSize !== pageSize ? 1 : nextPage);
                        setPageSize(nextSize);
                    },
                }}
            />
            {mode === "merchant" ? <CreateCardsModal open={createOpen} agents={agentOptions} products={(products.data ?? []).map((item) => ({ value: item.productId, label: item.name }))} onClose={() => setCreateOpen(false)} onCreated={refresh} /> : null}
            {readOnly ? (
                <CreateCardsModal
                    open={createOpen}
                    merchants={(merchantOptions ?? []).map((item) => ({ value: item.id, label: item.displayName }))}
                    initialMerchant={merchant}
                    agents={[]}
                    products={(adminProducts.data ?? []).filter((item) => item.enabled && item.ownerPartnerId).map((item) => ({ value: item.productId, label: item.name, owner: item.ownerPartnerId ?? "" }))}
                    onClose={() => setCreateOpen(false)}
                    onCreated={refresh}
                />
            ) : null}
            <AssignAgentModal card={assignCard} agents={agentOptions} canRecall={mode === "merchant"} onClose={() => setAssignCard(null)} onSubmit={(card, agentId) => mutate(card, { agentId }, agentId ? "已分配" : "已收回到商户库存")} />
            <FastaiUnbindDevicesModal card={unbindCard} onClose={() => setUnbindCard(null)} onDone={refresh} />
            <NoteModal card={noteCard} onClose={() => setNoteCard(null)} onSubmit={(card, note) => mutate(card, { note }, "备注已保存")} />
        </div>
    );
}

function Stat({ label, value }: { label: string; value?: number }) {
    return (
        <div className="fastai-partner-stat">
            <span>{label}</span>
            <strong>{value === undefined ? "—" : value.toLocaleString("zh-CN")}</strong>
        </div>
    );
}

type Option = { value: string; label: string };

/** 传入 merchants 时是管理员代商户生成：必须选商户，品牌客户端只列该商户名下的。 */
function CreateCardsModal({
    open,
    agents,
    products,
    merchants,
    initialMerchant,
    onClose,
    onCreated,
}: {
    open: boolean;
    agents: Option[];
    products: (Option & { owner?: string })[];
    merchants?: Option[];
    initialMerchant?: string;
    onClose: () => void;
    onCreated: () => void;
}) {
    const { message } = App.useApp();
    const [form] = Form.useForm<CreateCardsInput & { merchantId?: string }>();
    const [submitting, setSubmitting] = useState(false);
    const merchantId = Form.useWatch("merchantId", form);
    const productOptions = merchants ? products.filter((item) => item.owner === merchantId) : products;
    const submit = async () => {
        const values = await form.validateFields();
        setSubmitting(true);
        try {
            const input: CreateCardsInput = {
                count: values.count,
                days: values.days,
                maxDevices: values.maxDevices,
                product: values.product?.trim() || undefined,
                clientProductId: values.clientProductId || undefined,
                note: values.note?.trim() || undefined,
                agentId: values.agentId || undefined,
            };
            const result = merchants ? await createAdminPartnerCards(values.merchantId ?? "", input) : await createPartnerCards(input);
            message.success(`已生成 ${result.count} 张卡密`);
            onCreated();
            onClose();
        } catch (error) {
            message.error(fastaiErrorText(error, "生成失败"));
        } finally {
            setSubmitting(false);
        }
    };
    return (
        <AppModal
            title="生成卡密"
            open={open}
            okText="生成"
            cancelText="取消"
            confirmLoading={submitting}
            onOk={() => void submit()}
            onCancel={onClose}
            afterOpenChange={(visible) => {
                if (!visible) return;
                form.resetFields();
                if (merchants) form.setFieldValue("merchantId", initialMerchant || undefined);
            }}
        >
            <Form form={form} layout="vertical" initialValues={{ count: 10, days: 30, maxDevices: 1, product: "漫剧 VIP" }} preserve={false}>
                {merchants ? (
                    <Form.Item name="merchantId" label="商户" extra="卡密进入该商户的库存，由商户自行分配和销售。" rules={[{ required: true, message: "请选择商户" }]}>
                        <Select placeholder="选择商户" options={merchants} showSearch optionFilterProp="label" onChange={() => form.setFieldValue("clientProductId", undefined)} />
                    </Form.Item>
                ) : null}
                <div className="grid grid-cols-3 gap-3">
                    <Form.Item name="count" label="数量" rules={[{ required: true, message: "请填写数量" }]}>
                        <InputNumber min={1} max={500} precision={0} className="w-full" />
                    </Form.Item>
                    <Form.Item name="days" label="有效天数" tooltip="0 表示永久" rules={[{ required: true, message: "请填写天数" }]}>
                        <InputNumber min={0} max={3650} precision={0} className="w-full" />
                    </Form.Item>
                    <Form.Item name="maxDevices" label="设备上限" rules={[{ required: true, message: "请填写设备上限" }]}>
                        <InputNumber min={1} max={100} precision={0} className="w-full" />
                    </Form.Item>
                </div>
                <Form.Item name="product" label="产品名称">
                    <Input maxLength={64} />
                </Form.Item>
                {productOptions.length ? (
                    <Form.Item name="clientProductId" label="关联品牌客户端">
                        <Select allowClear placeholder="不关联" options={productOptions.map(({ value, label }) => ({ value, label }))} />
                    </Form.Item>
                ) : null}
                {merchants ? null : (
                    <Form.Item name="agentId" label="直接分配给代理">
                        <Select allowClear placeholder="留在商户库存" options={agents} showSearch optionFilterProp="label" />
                    </Form.Item>
                )}
                <Form.Item name="note" label="备注">
                    <Input maxLength={200} />
                </Form.Item>
            </Form>
        </AppModal>
    );
}

function AssignAgentModal({ card, agents, canRecall, onClose, onSubmit }: { card: LicenseCard | null; agents: Option[]; canRecall: boolean; onClose: () => void; onSubmit: (card: LicenseCard, agentId: string | null) => Promise<boolean> }) {
    const [value, setValue] = useState<string>("");
    const [submitting, setSubmitting] = useState(false);
    const options = canRecall ? [{ value: "", label: "收回到商户库存" }, ...agents] : agents;
    return (
        <AppModal
            title="分配卡密"
            open={Boolean(card)}
            okText="确定"
            cancelText="取消"
            confirmLoading={submitting}
            okButtonProps={{ disabled: !canRecall && !value }}
            afterOpenChange={(visible) => visible && setValue(card?.agentId ?? "")}
            onCancel={onClose}
            onOk={async () => {
                if (!card) return;
                setSubmitting(true);
                const ok = await onSubmit(card, value || null);
                setSubmitting(false);
                if (ok) onClose();
            }}
        >
            <p className="fastai-partner-muted mb-3">{card?.code}</p>
            <Select className="w-full" aria-label="选择代理" value={value} onChange={setValue} options={options} showSearch optionFilterProp="label" placeholder="选择下级代理" />
        </AppModal>
    );
}

function NoteModal({ card, onClose, onSubmit }: { card: LicenseCard | null; onClose: () => void; onSubmit: (card: LicenseCard, note: string) => Promise<boolean> }) {
    const [value, setValue] = useState("");
    const [submitting, setSubmitting] = useState(false);
    return (
        <AppModal
            title="编辑备注"
            open={Boolean(card)}
            okText="保存"
            cancelText="取消"
            confirmLoading={submitting}
            afterOpenChange={(visible) => visible && setValue(card?.note ?? "")}
            onCancel={onClose}
            onOk={async () => {
                if (!card) return;
                setSubmitting(true);
                const ok = await onSubmit(card, value.trim());
                setSubmitting(false);
                if (ok) onClose();
            }}
        >
            <Input.TextArea aria-label="备注" value={value} maxLength={200} showCount autoSize={{ minRows: 2, maxRows: 5 }} onChange={(event) => setValue(event.target.value)} />
        </AppModal>
    );
}

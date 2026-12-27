// fastai：后台合作伙伴管理——审批、启停、改名、能力开通、关联 API 代理 ID、添加商户；原商户账号绑定情况；全部卡密可代商户生成、解绑设备，其余只读。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Checkbox, Form, Input, InputNumber, Popconfirm, Select, Switch, Table, Tabs, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Pencil, Plus, RefreshCw, Search } from "lucide-react";
import { useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { FastaiRenameModal } from "@/pages/fastai-partner/fastai-partner-accounts-panel";
import { FastaiPartnerCardsPanel } from "@/pages/fastai-partner/fastai-partner-cards-panel";
import { fastaiErrorText, formatFastaiDate } from "@/pages/fastai-partner/fastai-partner-format";
import {
    createAdminPartner,
    listAdminLegacyAccounts,
    listAdminPartners,
    PARTNER_APPROVAL_LABELS,
    PARTNER_CAPABILITY_LABELS,
    PARTNER_ROLE_LABELS,
    setAdminPartnerCapabilities,
    updateAdminPartner,
    type AdminPartnerUpdate,
    type LegacyAccount,
    type PartnerAccount,
    type PartnerApprovalStatus,
    type PartnerCapability,
    type PartnerRole,
} from "@/services/api/fastai-partner";

import { AdminPageFrame } from "../components/admin-shell";

const APPROVAL_COLORS: Record<PartnerApprovalStatus, string> = { pending: "gold", approved: "green", rejected: "red" };
const CAPABILITIES = Object.keys(PARTNER_CAPABILITY_LABELS) as PartnerCapability[];

/** 已审批的商户，用于卡密筛选和品牌产品归属。 */
export function useFastaiApprovedMerchants() {
    return useQuery({
        queryKey: ["fastai-admin", "merchants"],
        queryFn: async () => (await listAdminPartners({ page: 1, pageSize: 500, role: "merchant", approval: "approved" })).items.map((item) => ({ id: item.id, displayName: item.displayName })),
    });
}

export default function FastaiPartnersPage() {
    const [tab, setTab] = useState("partners");
    const [createOpen, setCreateOpen] = useState(false);
    const merchants = useFastaiApprovedMerchants();
    return (
        <AdminPageFrame
            title="合作伙伴"
            description="审批商户与代理、开通能力；可代商户生成卡密、解绑电脑。"
            scroll
            actions={
                <Button type="primary" icon={<Plus className="size-3.5" />} onClick={() => setCreateOpen(true)}>
                    添加商户
                </Button>
            }
        >
            <Tabs
                activeKey={tab}
                onChange={setTab}
                destroyOnHidden
                items={[
                    { key: "partners", label: "合作伙伴", children: <PartnersTable /> },
                    { key: "cards", label: "全部卡密", children: <FastaiPartnerCardsPanel mode="admin" merchantOptions={merchants.data ?? []} /> },
                    { key: "legacy", label: "原商户账号", children: <LegacyAccountsTable /> },
                ]}
            />
            <CreateMerchantModal open={createOpen} onClose={() => setCreateOpen(false)} />
        </AdminPageFrame>
    );
}

function PartnersTable() {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [approval, setApproval] = useState("");
    const [role, setRole] = useState("");
    const [keyword, setKeyword] = useState("");
    const q = useDebouncedValue(keyword.trim());
    const [busyId, setBusyId] = useState("");
    const [rejecting, setRejecting] = useState<PartnerAccount | null>(null);
    const [renaming, setRenaming] = useState<PartnerAccount | null>(null);
    const [editing, setEditing] = useState<PartnerAccount | null>(null);
    const partners = useQuery({ queryKey: ["fastai-admin", "partners", approval, role, q, page, pageSize], queryFn: () => listAdminPartners({ page, pageSize, approval: approval || undefined, role: role || undefined, q: q || undefined }) });

    const refresh = () => void queryClient.invalidateQueries({ queryKey: ["fastai-admin"] });
    const update = async (partner: PartnerAccount, input: AdminPartnerUpdate, done: string) => {
        setBusyId(partner.id);
        try {
            await updateAdminPartner(partner.id, input);
            message.success(done);
            refresh();
            return true;
        } catch (error) {
            message.error(fastaiErrorText(error, "操作失败"));
            return false;
        } finally {
            setBusyId("");
        }
    };

    const columns: ColumnsType<PartnerAccount> = [
        {
            title: "名称",
            dataIndex: "displayName",
            render: (value: string, partner) => (
                <span className="inline-flex items-center gap-1">
                    {value}
                    <Button size="small" type="text" aria-label={`修改 ${value} 的名称`} icon={<Pencil className="size-3.5" />} onClick={() => setRenaming(partner)} />
                </span>
            ),
        },
        { title: "账号", dataIndex: "userName", render: (value: string) => value || "—" },
        { title: "角色", dataIndex: "role", render: (value: PartnerRole) => PARTNER_ROLE_LABELS[value] ?? value },
        { title: "上级", dataIndex: "parentName", render: (value: string) => value || "—" },
        {
            title: "审批",
            dataIndex: "approvalStatus",
            render: (value: PartnerApprovalStatus, partner) => (
                <Tag color={APPROVAL_COLORS[value]} title={value === "rejected" ? partner.rejectionReason : undefined}>
                    {PARTNER_APPROVAL_LABELS[value] ?? value}
                </Tag>
            ),
        },
        {
            title: "能力",
            dataIndex: "capabilities",
            render: (value: PartnerCapability[]) => (value.length ? value.map((item) => <Tag key={item}>{PARTNER_CAPABILITY_LABELS[item] ?? item}</Tag>) : <span className="text-foreground/50">—</span>),
        },
        { title: "API 代理 ID", dataIndex: "newapiAgentId", render: (value: number | null) => value ?? "—" },
        { title: "卡密", dataIndex: "cardCount", align: "right" },
        { title: "创建时间", dataIndex: "createdAt", render: (value: number) => formatFastaiDate(value) },
        {
            title: "启用",
            dataIndex: "enabled",
            render: (value: boolean, partner) => <Switch size="small" checked={value} loading={busyId === partner.id} aria-label={value ? "停用" : "启用"} onChange={(enabled) => void update(partner, { enabled }, enabled ? "已启用" : "已停用")} />,
        },
        {
            title: "操作",
            key: "actions",
            fixed: "right",
            render: (_, partner) => (
                <div className="flex flex-wrap gap-1">
                    {partner.approvalStatus !== "approved" ? (
                        <Popconfirm title={`通过 ${partner.displayName} 的申请？`} okText="通过" cancelText="取消" onConfirm={() => update(partner, { approvalStatus: "approved" }, "已通过")}>
                            <Button size="small" type="link" disabled={busyId === partner.id}>
                                通过
                            </Button>
                        </Popconfirm>
                    ) : null}
                    {partner.approvalStatus !== "rejected" ? (
                        <Button size="small" type="link" danger disabled={busyId === partner.id} onClick={() => setRejecting(partner)}>
                            拒绝
                        </Button>
                    ) : null}
                    <Button size="small" type="link" onClick={() => setEditing(partner)}>
                        能力与关联
                    </Button>
                </div>
            ),
        },
    ];

    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <div className="flex flex-wrap items-center gap-2">
                <Input
                    allowClear
                    className="max-w-xs"
                    prefix={<Search className="size-3.5" aria-hidden />}
                    placeholder="搜索名称或账号"
                    aria-label="搜索合作伙伴"
                    value={keyword}
                    onChange={(event) => {
                        setKeyword(event.target.value);
                        setPage(1);
                    }}
                />
                <Select
                    className="min-w-28"
                    aria-label="按审批状态筛选"
                    value={approval}
                    onChange={(value) => {
                        setApproval(value);
                        setPage(1);
                    }}
                    options={[{ value: "", label: "全部状态" }, ...(Object.keys(PARTNER_APPROVAL_LABELS) as PartnerApprovalStatus[]).map((value) => ({ value, label: PARTNER_APPROVAL_LABELS[value] }))]}
                />
                <Select
                    className="min-w-24"
                    aria-label="按角色筛选"
                    value={role}
                    onChange={(value) => {
                        setRole(value);
                        setPage(1);
                    }}
                    options={[{ value: "", label: "全部角色" }, ...(Object.keys(PARTNER_ROLE_LABELS) as PartnerRole[]).map((value) => ({ value, label: PARTNER_ROLE_LABELS[value] }))]}
                />
                <span className="flex-1" />
                <Button icon={<RefreshCw className="size-3.5" />} loading={partners.isFetching} onClick={refresh}>
                    刷新
                </Button>
            </div>
            {partners.error ? <p className="text-sm text-foreground/60">{fastaiErrorText(partners.error, "读取合作伙伴失败")}</p> : null}
            <Table<PartnerAccount>
                rowKey="id"
                size="middle"
                loading={partners.isPending}
                columns={columns}
                dataSource={partners.data?.items ?? []}
                scroll={{ x: "max-content" }}
                locale={{ emptyText: "暂无合作伙伴" }}
                pagination={{
                    current: page,
                    pageSize,
                    total: partners.data?.total ?? 0,
                    showSizeChanger: true,
                    showTotal: (total) => `共 ${total} 个`,
                    onChange: (nextPage, nextSize) => {
                        setPage(nextSize !== pageSize ? 1 : nextPage);
                        setPageSize(nextSize);
                    },
                }}
            />
            <RejectModal partner={rejecting} onClose={() => setRejecting(null)} onSubmit={(partner, reason) => update(partner, { approvalStatus: "rejected", rejectionReason: reason }, "已拒绝")} />
            <FastaiRenameModal
                title="修改名称"
                initial={renaming?.displayName ?? ""}
                open={Boolean(renaming)}
                onClose={() => setRenaming(null)}
                onSubmit={(displayName) => (renaming ? update(renaming, { displayName }, "名称已更新") : Promise.resolve(false))}
            />
            <CapabilitiesModal partner={editing} onClose={() => setEditing(null)} onSaved={refresh} />
        </div>
    );
}

function RejectModal({ partner, onClose, onSubmit }: { partner: PartnerAccount | null; onClose: () => void; onSubmit: (partner: PartnerAccount, reason: string) => Promise<boolean> }) {
    const [reason, setReason] = useState("");
    const [submitting, setSubmitting] = useState(false);
    return (
        <AppModal
            title={`拒绝 ${partner?.displayName ?? ""} 的申请`}
            open={Boolean(partner)}
            okText="拒绝"
            okButtonProps={{ danger: true, disabled: !reason.trim() }}
            cancelText="取消"
            confirmLoading={submitting}
            afterOpenChange={(visible) => visible && setReason("")}
            onCancel={onClose}
            onOk={async () => {
                if (!partner) return;
                setSubmitting(true);
                const ok = await onSubmit(partner, reason.trim());
                setSubmitting(false);
                if (ok) onClose();
            }}
        >
            <Input.TextArea aria-label="拒绝原因" placeholder="拒绝原因，申请人可见" value={reason} maxLength={200} showCount autoSize={{ minRows: 2, maxRows: 5 }} onChange={(event) => setReason(event.target.value)} />
        </AppModal>
    );
}

function CapabilitiesModal({ partner, onClose, onSaved }: { partner: PartnerAccount | null; onClose: () => void; onSaved: () => void }) {
    const { message } = App.useApp();
    const [capabilities, setCapabilities] = useState<PartnerCapability[]>([]);
    const [agentId, setAgentId] = useState<number | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const save = async () => {
        if (!partner) return;
        setSubmitting(true);
        try {
            const sameCapabilities = capabilities.length === partner.capabilities.length && capabilities.every((item) => partner.capabilities.includes(item));
            if (!sameCapabilities) await setAdminPartnerCapabilities(partner.id, capabilities);
            // 后端约定：0 表示清除关联，null 视为未提供。
            if (agentId !== partner.newapiAgentId) await updateAdminPartner(partner.id, { newapiAgentId: agentId ?? 0 });
            message.success("已保存");
            onSaved();
            onClose();
        } catch (error) {
            message.error(fastaiErrorText(error, "保存失败"));
        } finally {
            setSubmitting(false);
        }
    };
    return (
        <AppModal
            title={`能力与关联 · ${partner?.displayName ?? ""}`}
            open={Boolean(partner)}
            okText="保存"
            cancelText="取消"
            confirmLoading={submitting}
            afterOpenChange={(visible) => {
                if (!visible || !partner) return;
                setCapabilities(partner.capabilities);
                setAgentId(partner.newapiAgentId);
            }}
            onCancel={onClose}
            onOk={() => void save()}
        >
            <Form layout="vertical">
                <Form.Item label="开通能力" extra="下级代理继承所属商户的品牌客户端。">
                    <Checkbox.Group value={capabilities} onChange={(value) => setCapabilities(value as PartnerCapability[])} options={CAPABILITIES.map((value) => ({ value, label: PARTNER_CAPABILITY_LABELS[value] }))} />
                </Form.Item>
                <Form.Item label="API 代理 ID" extra="该合作伙伴同时是 API 代理时填写，只做关联引用；留空表示无。">
                    <InputNumber className="w-full" min={1} precision={0} value={agentId} onChange={(value) => setAgentId(typeof value === "number" ? value : null)} placeholder="无" />
                </Form.Item>
            </Form>
        </AppModal>
    );
}

function CreateMerchantModal({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const [form] = Form.useForm<{ account: string; displayName: string }>();
    const [submitting, setSubmitting] = useState(false);
    const submit = async () => {
        const values = await form.validateFields();
        setSubmitting(true);
        try {
            await createAdminPartner({ account: values.account.trim(), displayName: values.displayName.trim() });
            message.success("商户已添加");
            void queryClient.invalidateQueries({ queryKey: ["fastai-admin"] });
            onClose();
        } catch (error) {
            message.error(fastaiErrorText(error, "添加失败"));
        } finally {
            setSubmitting(false);
        }
    };
    return (
        <AppModal title="添加商户" open={open} okText="添加" cancelText="取消" confirmLoading={submitting} onOk={() => void submit()} onCancel={onClose} afterOpenChange={(visible) => visible && form.resetFields()}>
            <p className="mb-3 text-sm text-foreground/60">为已有账号直接开通商户身份（无需审批），之后可在「能力与关联」中开通能力。</p>
            <Form form={form} layout="vertical" preserve={false}>
                <Form.Item name="account" label="账号" rules={[{ required: true, whitespace: true, message: "请填写账号" }]}>
                    <Input placeholder="邮箱、用户名或手机号" maxLength={128} />
                </Form.Item>
                <Form.Item name="displayName" label="商户名称" rules={[{ required: true, whitespace: true, message: "请填写商户名称" }]}>
                    <Input maxLength={64} />
                </Form.Item>
            </Form>
        </AppModal>
    );
}

function LegacyAccountsTable() {
    const [filter, setFilter] = useState<"" | "bound" | "unbound">("");
    const legacy = useQuery({ queryKey: ["fastai-admin", "legacy"], queryFn: listAdminLegacyAccounts });
    const rows = (legacy.data ?? []).filter((item) => (filter === "bound" ? Boolean(item.boundUserId) : filter === "unbound" ? !item.boundUserId : true));
    const columns: ColumnsType<LegacyAccount> = [
        { title: "原用户名", dataIndex: "username" },
        { title: "名称", dataIndex: "displayName", render: (value: string) => value || "—" },
        { title: "角色", dataIndex: "role", render: (value: PartnerRole) => PARTNER_ROLE_LABELS[value] ?? value },
        { title: "原商户 ID", dataIndex: "legacyMerchantId", render: (value: string) => value || "—" },
        { title: "绑定状态", dataIndex: "boundUserId", render: (value: string | null) => (value ? <Tag color="green">已绑定</Tag> : <Tag>待绑定</Tag>) },
        { title: "绑定时间", dataIndex: "boundAt", render: (value: number | null) => formatFastaiDate(value, true) },
    ];
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <div className="flex flex-wrap items-center gap-2">
                <Select
                    className="min-w-28"
                    aria-label="按绑定状态筛选"
                    value={filter}
                    onChange={setFilter}
                    options={[
                        { value: "", label: "全部" },
                        { value: "bound", label: "已绑定" },
                        { value: "unbound", label: "待绑定" },
                    ]}
                />
                <span className="text-sm text-foreground/60">原商户账号在合作伙伴中心用原用户名和密码验证一次后绑定到图灵账号。</span>
                <span className="flex-1" />
                <Button icon={<RefreshCw className="size-3.5" />} loading={legacy.isFetching} onClick={() => void legacy.refetch()}>
                    刷新
                </Button>
            </div>
            {legacy.error ? <p className="text-sm text-foreground/60">{fastaiErrorText(legacy.error, "读取原商户账号失败")}</p> : null}
            <Table<LegacyAccount> rowKey="id" size="middle" loading={legacy.isPending} columns={columns} dataSource={rows} scroll={{ x: "max-content" }} locale={{ emptyText: "没有原商户账号" }} pagination={{ pageSize: 50, hideOnSinglePage: true }} />
        </div>
    );
}

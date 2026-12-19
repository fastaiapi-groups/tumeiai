// fastai：下级代理列表与邀请链接。只返回当前合作伙伴自己的下级（递归），权限由后端校验。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Input, Select, Switch, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Copy, Pencil, RefreshCw } from "lucide-react";
import { useState } from "react";

import { AppModal } from "@/components/ui/product/app-modal";
import { listPartnerAccounts, PARTNER_APPROVAL_LABELS, PARTNER_ROLE_LABELS, updatePartnerAccount, type Partner, type PartnerAccount, type PartnerApprovalStatus } from "@/services/api/fastai-partner";

import { copyFastaiText, fastaiErrorText, formatFastaiDate } from "./fastai-partner-format";

const APPROVAL_COLORS: Record<PartnerApprovalStatus, string> = { pending: "gold", approved: "green", rejected: "red" };

export function fastaiPartnerInviteLink(partnerId: string) {
    return `${window.location.origin}/partner?invite=${encodeURIComponent(partnerId)}`;
}

export function FastaiPartnerAccountsPanel({ partner }: { partner: Partner }) {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [approval, setApproval] = useState("");
    const [renaming, setRenaming] = useState<PartnerAccount | null>(null);
    const [busyId, setBusyId] = useState("");
    const accounts = useQuery({ queryKey: ["fastai-partner", "accounts", approval, page, pageSize], queryFn: () => listPartnerAccounts({ page, pageSize, approval: approval || undefined }) });
    const link = fastaiPartnerInviteLink(partner.id);

    const refresh = () => void queryClient.invalidateQueries({ queryKey: ["fastai-partner", "accounts"] });
    const update = async (account: PartnerAccount, input: { enabled?: boolean; displayName?: string }, done: string) => {
        setBusyId(account.id);
        try {
            await updatePartnerAccount(account.id, input);
            message.success(done);
            refresh();
            void queryClient.invalidateQueries({ queryKey: ["fastai-partner", "agents"] });
            return true;
        } catch (error) {
            message.error(fastaiErrorText(error, "操作失败"));
            return false;
        } finally {
            setBusyId("");
        }
    };

    const copy = async () => {
        try {
            await copyFastaiText(link);
            message.success("邀请链接已复制");
        } catch {
            message.error("复制失败，请手动选择后复制");
        }
    };

    const columns: ColumnsType<PartnerAccount> = [
        {
            title: "名称",
            dataIndex: "displayName",
            render: (value: string, account) => (
                <span className="inline-flex items-center gap-1">
                    {value}
                    <Button size="small" type="text" aria-label={`修改 ${value} 的名称`} icon={<Pencil className="size-3.5" />} onClick={() => setRenaming(account)} />
                </span>
            ),
        },
        { title: "账号", dataIndex: "userName", render: (value: string) => value || "—" },
        { title: "角色", dataIndex: "role", render: (value: PartnerAccount["role"]) => PARTNER_ROLE_LABELS[value] ?? value },
        { title: "上级", dataIndex: "parentName", render: (value: string) => value || "—" },
        {
            title: "审批",
            dataIndex: "approvalStatus",
            render: (value: PartnerApprovalStatus, account) => (
                <Tag color={APPROVAL_COLORS[value]} title={value === "rejected" ? account.rejectionReason : undefined}>
                    {PARTNER_APPROVAL_LABELS[value] ?? value}
                </Tag>
            ),
        },
        { title: "持有卡密", dataIndex: "cardCount", align: "right" },
        { title: "加入时间", dataIndex: "createdAt", render: (value: number) => formatFastaiDate(value) },
        {
            title: "启用",
            dataIndex: "enabled",
            render: (value: boolean, account) => (
                <Switch size="small" checked={value} loading={busyId === account.id} aria-label={value ? "停用该代理" : "启用该代理"} onChange={(enabled) => void update(account, { enabled }, enabled ? "已启用" : "已停用，其下级同时无法使用")} />
            ),
        },
    ];

    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <section className="fastai-partner-card" aria-label="邀请链接">
                <h3>邀请下级代理</h3>
                <p>把链接发给想加入的人，对方登录后提交申请，平台审核通过即成为你的下级代理。</p>
                <div className="fastai-partner-link-row">
                    <Input readOnly value={link} aria-label="邀请链接" onFocus={(event) => event.currentTarget.select()} />
                    <Button type="primary" icon={<Copy className="size-3.5" />} onClick={() => void copy()}>
                        复制链接
                    </Button>
                </div>
            </section>
            <div className="fastai-partner-toolbar">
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
                <span className="fastai-partner-toolbar-spacer" />
                <Button icon={<RefreshCw className="size-3.5" />} loading={accounts.isFetching} onClick={refresh}>
                    刷新
                </Button>
            </div>
            {accounts.error ? <p className="fastai-partner-muted">{fastaiErrorText(accounts.error, "读取下级代理失败")}</p> : null}
            <Table<PartnerAccount>
                rowKey="id"
                size="middle"
                loading={accounts.isPending}
                columns={columns}
                dataSource={accounts.data?.items ?? []}
                scroll={{ x: "max-content" }}
                locale={{ emptyText: "还没有下级代理" }}
                pagination={{
                    current: page,
                    pageSize,
                    total: accounts.data?.total ?? 0,
                    showTotal: (total) => `共 ${total} 个`,
                    onChange: (nextPage, nextSize) => {
                        setPage(nextSize !== pageSize ? 1 : nextPage);
                        setPageSize(nextSize);
                    },
                }}
            />
            <FastaiRenameModal
                title="修改名称"
                initial={renaming?.displayName ?? ""}
                open={Boolean(renaming)}
                onClose={() => setRenaming(null)}
                onSubmit={(displayName) => (renaming ? update(renaming, { displayName }, "名称已更新") : Promise.resolve(false))}
            />
        </div>
    );
}

export function FastaiRenameModal({ title, initial, open, onClose, onSubmit }: { title: string; initial: string; open: boolean; onClose: () => void; onSubmit: (value: string) => Promise<boolean> }) {
    const [value, setValue] = useState("");
    const [submitting, setSubmitting] = useState(false);
    return (
        <AppModal
            title={title}
            open={open}
            okText="保存"
            cancelText="取消"
            confirmLoading={submitting}
            okButtonProps={{ disabled: !value.trim() }}
            afterOpenChange={(visible) => visible && setValue(initial)}
            onCancel={onClose}
            onOk={async () => {
                setSubmitting(true);
                const ok = await onSubmit(value.trim());
                setSubmitting(false);
                if (ok) onClose();
            }}
        >
            <Input aria-label="名称" value={value} maxLength={64} onChange={(event) => setValue(event.target.value)} />
        </AppModal>
    );
}

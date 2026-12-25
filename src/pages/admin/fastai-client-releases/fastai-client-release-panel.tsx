// fastai：单个品牌产品的发布记录——新建草稿、按平台分片上传、签名（服务端 / 离线）、发布、撤回。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Checkbox, Form, Input, Popconfirm, Progress, Switch, Table, Tag } from "antd";
import type { FormInstance } from "antd";
import type { ColumnsType } from "antd/es/table";
import { Plus, RefreshCw, Upload } from "lucide-react";
import { useRef, useState } from "react";

import { AppDrawer } from "@/components/ui/product/app-drawer";
import { AppModal } from "@/components/ui/product/app-modal";
import { copyFastaiText, fastaiErrorText, formatFastaiDate } from "@/pages/fastai-partner/fastai-partner-format";
import {
    CLIENT_RELEASE_STATUS_LABELS,
    CLIENT_TARGET_LABELS,
    clientAssetHref,
    createClientRelease,
    formatClientBytes,
    getClientReleaseManifest,
    listClientReleases,
    prepareClientRelease,
    publishClientRelease,
    randomUploadId,
    updateClientReleaseOptions,
    uploadClientAsset,
    validateClientRelease,
    withdrawClientRelease,
    type ClientProduct,
    type ClientRelease,
    type ClientReleaseEnvelope,
    type ClientReleaseStatus,
} from "@/services/api/fastai-client-updates";

const STATUS_COLORS: Record<ClientReleaseStatus, string> = { draft: "default", ready: "blue", published: "green", withdrawn: "red" };

export function releaseQueryKey(productId: string) {
    return ["fastai-admin", "client-releases", productId] as const;
}

export type ReleaseFormValues = { version: string; notes: string; required_targets: string[]; mandatory: boolean };

export function FastaiClientReleasePanel({ product }: { product: ClientProduct }) {
    const queryClient = useQueryClient();
    const [createOpen, setCreateOpen] = useState(false);
    const [activeId, setActiveId] = useState<number | null>(null);
    const releases = useQuery({ queryKey: releaseQueryKey(product.productId), queryFn: () => listClientReleases(product.productId) });
    const active = releases.data?.find((item) => item.id === activeId) ?? null;
    const refresh = () => void queryClient.invalidateQueries({ queryKey: releaseQueryKey(product.productId) });

    const columns: ColumnsType<ClientRelease> = [
        { title: "版本", dataIndex: "version", render: (value: string, release) => <span className="font-medium">{`v${value}${release.channel && release.channel !== "stable" ? ` · ${release.channel}` : ""}`}</span> },
        { title: "状态", dataIndex: "status", render: (value: ClientReleaseStatus) => <Tag color={STATUS_COLORS[value]}>{CLIENT_RELEASE_STATUS_LABELS[value] ?? value}</Tag> },
        { title: "强制更新", key: "mandatory", render: (_, release) => (release.options.mandatory ? "是" : "否") },
        { title: "安装包", key: "assets", render: (_, release) => `${release.assets.length} / ${release.required_targets.length}` },
        { title: "创建时间", dataIndex: "created_at", render: (value: string) => formatFastaiDate(value, true) },
        { title: "发布时间", dataIndex: "published_at", render: (value?: string) => formatFastaiDate(value, true) },
        {
            title: "操作",
            key: "actions",
            fixed: "right",
            render: (_, release) => (
                <Button size="small" type="link" onClick={() => setActiveId(release.id)}>
                    {release.status === "draft" || release.status === "ready" ? "继续处理" : "查看"}
                </Button>
            ),
        },
    ];

    return (
        <section className="fastai-client-release-panel" aria-label={`${product.name} 的发布`}>
            <header className="fastai-client-release-header">
                <div>
                    <h2>{product.name}</h2>
                    <p>
                        {product.productId} · {product.signingMode === "server" ? "服务端签名" : "离线签名"} · 清单 v{product.manifestSchema}
                        {product.enabled ? "" : " · 已停用"}
                    </p>
                    <p>允许平台：{product.allowedTargets.map((target) => CLIENT_TARGET_LABELS[target] ?? target).join("、") || "—"}</p>
                </div>
                <div className="flex gap-2">
                    <Button icon={<RefreshCw className="size-3.5" />} loading={releases.isFetching} onClick={refresh}>
                        刷新
                    </Button>
                    <Button type="primary" icon={<Plus className="size-3.5" />} onClick={() => setCreateOpen(true)}>
                        新建发布
                    </Button>
                </div>
            </header>
            {releases.error ? <p className="text-sm text-foreground/60">{fastaiErrorText(releases.error, "读取发布记录失败")}</p> : null}
            <Table<ClientRelease>
                rowKey="id"
                size="middle"
                loading={releases.isPending}
                columns={columns}
                dataSource={releases.data ?? []}
                scroll={{ x: "max-content" }}
                locale={{ emptyText: "还没有发布记录" }}
                pagination={{ pageSize: 20, hideOnSinglePage: true }}
            />
            <CreateReleaseModal
                open={createOpen}
                product={product}
                onClose={() => setCreateOpen(false)}
                onCreated={(release) => {
                    refresh();
                    setActiveId(release.id);
                }}
            />
            <ReleaseDrawer product={product} release={active} onClose={() => setActiveId(null)} onChanged={refresh} />
        </section>
    );
}

function CreateReleaseModal({ open, product, onClose, onCreated }: { open: boolean; product: ClientProduct; onClose: () => void; onCreated: (release: ClientRelease) => void }) {
    const { message } = App.useApp();
    const [form] = Form.useForm<ReleaseFormValues>();
    const [submitting, setSubmitting] = useState(false);
    const submit = async () => {
        const values = await form.validateFields();
        setSubmitting(true);
        try {
            const release = await createClientRelease(product.productId, { version: values.version.trim(), notes: values.notes?.trim() ?? "", required_targets: values.required_targets, options: { mandatory: Boolean(values.mandatory) } });
            message.success("发布草稿已创建，请上传安装包");
            onCreated(release);
            onClose();
        } catch (error) {
            message.error(fastaiErrorText(error, "创建失败"));
        } finally {
            setSubmitting(false);
        }
    };
    return (
        <AppModal
            title={`新建发布 · ${product.name}`}
            open={open}
            okText="创建草稿"
            cancelText="取消"
            confirmLoading={submitting}
            onOk={() => void submit()}
            onCancel={onClose}
            afterOpenChange={(visible) => visible && form.setFieldsValue({ version: "", notes: "", required_targets: product.allowedTargets, mandatory: false })}
        >
            <ReleaseFields targets={product.allowedTargets} form={form} />
        </AppModal>
    );
}

export function ReleaseFields({ targets, form }: { targets: string[]; form: FormInstance<ReleaseFormValues> }) {
    return (
        <Form form={form} layout="vertical">
            <Form.Item
                name="version"
                label="版本号"
                rules={[
                    { required: true, whitespace: true, message: "请填写版本号" },
                    { pattern: /^\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?$/, message: "格式如 0.2.41" },
                ]}
            >
                <Input maxLength={32} placeholder="0.2.41" />
            </Form.Item>
            <Form.Item name="notes" label="更新说明">
                <Input.TextArea maxLength={4000} autoSize={{ minRows: 3, maxRows: 8 }} placeholder="每行一条，会显示在客户端的更新窗口里" />
            </Form.Item>
            <Form.Item name="required_targets" label="必需平台" rules={[{ required: true, type: "array", min: 1, message: "至少选择一个平台" }]}>
                <Checkbox.Group options={targets.map((value) => ({ value, label: CLIENT_TARGET_LABELS[value] ?? value }))} />
            </Form.Item>
            <Form.Item name="mandatory" label="强制更新" valuePropName="checked" extra="打开后，用户必须更新才能继续使用。下一个版本如果不打开，还没更新的用户就不再强制。">
                <Switch />
            </Form.Item>
        </Form>
    );
}

function splitTarget(target: string) {
    const [platform, arch = "any"] = target.split("/");
    return { platform, arch };
}

function ReleaseDrawer({ product, release, onClose, onChanged }: { product: ClientProduct; release: ClientRelease | null; onClose: () => void; onChanged: () => void }) {
    const { message, modal } = App.useApp();
    const [notes, setNotes] = useState("");
    const [mandatory, setMandatory] = useState(false);
    const [saving, setSaving] = useState(false);
    const [progress, setProgress] = useState<Record<string, number>>({});
    const [signing, setSigning] = useState(false);
    const [envelopeText, setEnvelopeText] = useState("");
    const [publishing, setPublishing] = useState(false);
    const [withdrawReason, setWithdrawReason] = useState("");
    const [withdrawOpen, setWithdrawOpen] = useState(false);
    // 同一文件重试时复用 upload_id，让服务端从已收到的位置续传。
    const uploadIds = useRef(new Map<string, string>());
    const editable = release?.status === "draft" || release?.status === "ready";
    const uploading = Object.keys(progress).length > 0;

    const run = async (action: () => Promise<unknown>, done: string, fallback: string) => {
        try {
            await action();
            message.success(done);
            onChanged();
            return true;
        } catch (error) {
            message.error(fastaiErrorText(error, fallback));
            return false;
        }
    };

    const saveOptions = async () => {
        if (!release) return;
        setSaving(true);
        await run(() => updateClientReleaseOptions(release.id, { notes: notes.trim(), mandatory }), "已保存", "保存失败");
        setSaving(false);
    };

    const upload = async (releaseId: number, target: string, file: File) => {
        const key = `${releaseId}:${target}:${file.name}:${file.size}:${file.lastModified}`;
        let uploadId = uploadIds.current.get(key);
        if (!uploadId) {
            uploadId = randomUploadId();
            uploadIds.current.set(key, uploadId);
        }
        setProgress((current) => ({ ...current, [target]: 0 }));
        try {
            await uploadClientAsset(releaseId, splitTarget(target), file, {
                uploadId,
                onProgress: (uploaded, total) => setProgress((current) => ({ ...current, [target]: total ? Math.floor((uploaded / total) * 100) : 100 })),
            });
            uploadIds.current.delete(key);
            message.success(`${CLIENT_TARGET_LABELS[target] ?? target} 安装包已上传`);
            onChanged();
        } catch (error) {
            message.error(`${fastaiErrorText(error, "上传失败")}；重新选择同一文件可续传`);
        } finally {
            setProgress((current) => {
                const next = { ...current };
                delete next[target];
                return next;
            });
        }
    };

    const pickFile = (target: string) => {
        if (!release) return;
        const releaseId = release.id;
        const input = document.createElement("input");
        input.type = "file";
        input.onchange = () => {
            const file = input.files?.[0];
            if (file) void upload(releaseId, target, file);
        };
        input.click();
    };

    const prepare = async () => {
        if (!release) return;
        setSigning(true);
        await run(() => prepareClientRelease(release.id), "清单已签名并校验，可以发布", "签名失败");
        setSigning(false);
    };

    const showManifest = async () => {
        if (!release) return;
        try {
            const manifest = JSON.stringify(await getClientReleaseManifest(release.id), null, 2);
            modal.info({
                title: "待签名清单",
                width: 640,
                content: <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all text-xs">{manifest}</pre>,
                okText: "复制并关闭",
                onOk: () => copyFastaiText(manifest).catch(() => message.error("复制失败，请手动选择后复制")),
            });
        } catch (error) {
            message.error(fastaiErrorText(error, "读取清单失败"));
        }
    };

    const validateOffline = async () => {
        if (!release) return;
        let envelope: ClientReleaseEnvelope;
        try {
            const parsed = JSON.parse(envelopeText) as Partial<ClientReleaseEnvelope>;
            if (!parsed.manifest_base64 || !parsed.signature || !parsed.key_id) throw new Error("missing");
            envelope = { manifest_base64: parsed.manifest_base64, signature: parsed.signature, key_id: parsed.key_id };
        } catch {
            message.error("请粘贴包含 manifest_base64、signature、key_id 的 JSON");
            return;
        }
        setSigning(true);
        const ok = await run(() => validateClientRelease(release.id, envelope), "签名校验通过，可以发布", "签名校验失败");
        if (ok) setEnvelopeText("");
        setSigning(false);
    };

    const publish = async () => {
        if (!release) return;
        setPublishing(true);
        await run(() => publishClientRelease(release.id), `v${release.version} 已发布`, "发布失败");
        setPublishing(false);
    };

    const withdraw = async () => {
        if (!release) return;
        const ok = await run(() => withdrawClientRelease(release.id, withdrawReason.trim()), "已撤回", "撤回失败");
        if (ok) setWithdrawOpen(false);
    };

    const missing = release ? release.required_targets.filter((target) => !release.assets.some((asset) => `${asset.platform}/${asset.arch}` === target)) : [];

    return (
        <AppDrawer
            title={release ? `${product.name} · v${release.version}` : ""}
            open={Boolean(release)}
            size={640}
            onClose={onClose}
            mask={{ closable: !uploading }}
            afterOpenChange={(visible) => {
                if (!visible || !release) return;
                setNotes(release.notes);
                setMandatory(release.options.mandatory);
                setEnvelopeText("");
            }}
        >
            {release ? (
                <div className="grid gap-6">
                    <div className="flex items-center gap-2">
                        <Tag color={STATUS_COLORS[release.status]}>{CLIENT_RELEASE_STATUS_LABELS[release.status]}</Tag>
                        <span className="text-sm text-foreground/60">创建于 {formatFastaiDate(release.created_at, true)}</span>
                    </div>

                    <section className="grid gap-2" aria-label="更新说明">
                        <h3 className="text-sm font-semibold">更新说明与选项</h3>
                        <Input.TextArea aria-label="更新说明" value={notes} disabled={!editable} maxLength={4000} autoSize={{ minRows: 3, maxRows: 8 }} onChange={(event) => setNotes(event.target.value)} />
                        <label className="inline-flex items-center gap-2 text-sm">
                            <Switch size="small" checked={mandatory} disabled={!editable} onChange={setMandatory} aria-label="强制更新" />
                            强制更新
                        </label>
                        {editable ? (
                            <div>
                                <Button loading={saving} onClick={() => void saveOptions()}>
                                    保存说明与选项
                                </Button>
                            </div>
                        ) : null}
                    </section>

                    <section className="grid gap-2" aria-label="安装包">
                        <h3 className="text-sm font-semibold">安装包</h3>
                        {release.required_targets.map((target) => {
                            const asset = release.assets.find((item) => `${item.platform}/${item.arch}` === target);
                            const percent = progress[target];
                            return (
                                <div key={target} className="fastai-client-asset-row">
                                    <div className="min-w-0 flex-1">
                                        <div className="text-sm font-medium">{CLIENT_TARGET_LABELS[target] ?? target}</div>
                                        {asset ? (
                                            <div className="truncate text-xs text-foreground/60" title={asset.sha256}>
                                                <a href={clientAssetHref(asset)} target="_blank" rel="noreferrer">
                                                    {asset.name}
                                                </a>
                                                {` · ${formatClientBytes(asset.size_bytes)} · SHA-256 ${asset.sha256.slice(0, 12)}…`}
                                            </div>
                                        ) : (
                                            <div className="text-xs text-foreground/60">未上传</div>
                                        )}
                                        {percent !== undefined ? <Progress percent={percent} size="small" /> : null}
                                    </div>
                                    {release.status === "draft" ? (
                                        <Button size="small" icon={<Upload className="size-3.5" />} loading={percent !== undefined} onClick={() => pickFile(target)}>
                                            {asset ? "重新上传" : "上传"}
                                        </Button>
                                    ) : null}
                                </div>
                            );
                        })}
                    </section>

                    {release.status === "draft" ? (
                        <section className="grid gap-2" aria-label="签名">
                            <h3 className="text-sm font-semibold">签名</h3>
                            {missing.length ? <p className="text-sm text-foreground/60">还缺 {missing.map((target) => CLIENT_TARGET_LABELS[target] ?? target).join("、")} 的安装包。</p> : null}
                            {product.signingMode === "server" ? (
                                <div>
                                    <Button type="primary" loading={signing} disabled={missing.length > 0 || uploading} onClick={() => void prepare()}>
                                        签名并校验
                                    </Button>
                                </div>
                            ) : (
                                <>
                                    <p className="text-sm text-foreground/60">离线签名：先查看并复制待签名清单，用离线私钥签名后，把签名结果 JSON 粘贴到下方。</p>
                                    <div>
                                        <Button disabled={missing.length > 0} onClick={() => void showManifest()}>
                                            查看待签名清单
                                        </Button>
                                    </div>
                                    <Input.TextArea
                                        aria-label="签名结果 JSON"
                                        placeholder='{"manifest_base64":"…","signature":"…","key_id":"…"}'
                                        value={envelopeText}
                                        autoSize={{ minRows: 3, maxRows: 6 }}
                                        onChange={(event) => setEnvelopeText(event.target.value)}
                                    />
                                    <div>
                                        <Button type="primary" loading={signing} disabled={!envelopeText.trim() || missing.length > 0} onClick={() => void validateOffline()}>
                                            校验签名
                                        </Button>
                                    </div>
                                </>
                            )}
                        </section>
                    ) : null}

                    {release.status === "ready" ? (
                        <section className="grid gap-2" aria-label="发布">
                            <h3 className="text-sm font-semibold">发布</h3>
                            <p className="text-sm text-foreground/60">发布后客户端检查更新即可获取此版本，下载页同步显示。</p>
                            <div>
                                <Popconfirm title={`发布 v${release.version}？`} okText="发布" cancelText="取消" onConfirm={() => publish()}>
                                    <Button type="primary" loading={publishing}>
                                        发布
                                    </Button>
                                </Popconfirm>
                            </div>
                        </section>
                    ) : null}

                    {release.status === "published" ? (
                        <section className="grid gap-2" aria-label="撤回">
                            <h3 className="text-sm font-semibold">撤回</h3>
                            <p className="text-sm text-foreground/60">发布于 {formatFastaiDate(release.published_at, true)}。撤回后客户端不再收到此版本。</p>
                            <div>
                                <Button
                                    danger
                                    onClick={() => {
                                        setWithdrawReason("");
                                        setWithdrawOpen(true);
                                    }}
                                >
                                    撤回此版本
                                </Button>
                            </div>
                        </section>
                    ) : null}
                </div>
            ) : null}
            <AppModal title="撤回发布" open={withdrawOpen} okText="撤回" okButtonProps={{ danger: true, disabled: !withdrawReason.trim() }} cancelText="取消" onCancel={() => setWithdrawOpen(false)} onOk={() => withdraw()}>
                <Input.TextArea aria-label="撤回原因" placeholder="撤回原因（记录到审计）" value={withdrawReason} maxLength={300} autoSize={{ minRows: 2, maxRows: 4 }} onChange={(event) => setWithdrawReason(event.target.value)} />
            </AppModal>
        </AppDrawer>
    );
}

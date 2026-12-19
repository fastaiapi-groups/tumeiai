// fastai：合作伙伴中心。按审批状态显示申请 / 绑定入口或状态说明；审批通过后按开通的能力显示分区。
// 不显示任何佣金数据（API 代理的计价与佣金在 API 代理中心）。
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Skeleton, Tabs } from "antd";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useSearchParams } from "react-router";

import { PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { getPartnerMe, PARTNER_CAPABILITY_LABELS, PARTNER_ROLE_LABELS, type Partner } from "@/services/api/fastai-partner";

import { FastaiPartnerAccountsPanel } from "./fastai-partner-accounts-panel";
import { FastaiPartnerBrandPanel } from "./fastai-partner-brand-panel";
import { FastaiPartnerCardsPanel } from "./fastai-partner-cards-panel";
import { fastaiErrorText } from "./fastai-partner-format";
import { FastaiPartnerApplyCard, FastaiPartnerBindLegacyCard } from "./fastai-partner-onboarding";
import "./fastai-partner.css";

export default function FastaiPartnerPage() {
    const queryClient = useQueryClient();
    const [searchParams] = useSearchParams();
    const invite = searchParams.get("invite")?.trim() ?? "";
    const me = useQuery({ queryKey: ["fastai-partner", "me"], queryFn: getPartnerMe });
    const reload = () => void queryClient.invalidateQueries({ queryKey: ["fastai-partner"] });
    const partner = me.data?.partner ?? null;

    return (
        <WorkspacePage className="fastai-partner-page">
            <PageHeader
                title="合作伙伴中心"
                description={partner ? `${partner.displayName} · ${PARTNER_ROLE_LABELS[partner.role]}` : "申请成为商户或代理，管理卡密、下级代理与品牌客户端。"}
                actions={
                    <Button icon={<RefreshCw className="size-3.5" />} loading={me.isFetching} onClick={reload}>
                        刷新
                    </Button>
                }
            />
            <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">
                {me.isPending ? (
                    <Skeleton active paragraph={{ rows: 6 }} />
                ) : me.error ? (
                    <section className="fastai-partner-card">
                        <p>{fastaiErrorText(me.error, "读取合作伙伴信息失败")}</p>
                        <div>
                            <Button onClick={() => void me.refetch()}>重试</Button>
                        </div>
                    </section>
                ) : !partner ? (
                    <div className="fastai-partner-onboarding">
                        <FastaiPartnerApplyCard inviteCode={invite} onDone={reload} />
                        <FastaiPartnerBindLegacyCard onDone={reload} />
                    </div>
                ) : partner.approvalStatus === "pending" ? (
                    <StatusCard title="申请审核中" text="你的申请已提交，平台审核通过后即可使用合作伙伴中心。" />
                ) : partner.approvalStatus === "rejected" ? (
                    <div className="fastai-partner-onboarding">
                        <StatusCard title="申请未通过" text={partner.rejectionReason ? `原因：${partner.rejectionReason}` : "如有疑问请联系平台客服。"} />
                        <FastaiPartnerApplyCard inviteCode={invite} onDone={reload} title="重新提交申请" />
                    </div>
                ) : !partner.enabled ? (
                    <StatusCard title="账号已停用" text="合作伙伴账号已被停用，卡密管理和下级代理暂不可用。如有疑问请联系上级或平台客服。" />
                ) : (
                    <ApprovedPartner partner={partner} apiAgentCenterUrl={me.data?.apiAgentCenterUrl ?? ""} />
                )}
            </div>
        </WorkspacePage>
    );
}

function StatusCard({ title, text }: { title: string; text: string }) {
    return (
        <section className="fastai-partner-card" aria-label={title}>
            <h2>{title}</h2>
            <p>{text}</p>
        </section>
    );
}

function ApprovedPartner({ partner, apiAgentCenterUrl }: { partner: Partner; apiAgentCenterUrl: string }) {
    const has = (capability: Partner["capabilities"][number]) => partner.capabilities.includes(capability);
    const items = [
        ...(has("license") ? [{ key: "cards", label: "卡密与设备", children: <FastaiPartnerCardsPanel mode={partner.role} brandProducts={has("client_brand")} /> }] : []),
        { key: "accounts", label: "下级代理", children: <FastaiPartnerAccountsPanel partner={partner} /> },
        ...(has("client_brand") ? [{ key: "brand", label: "品牌客户端", children: <FastaiPartnerBrandPanel /> }] : []),
        ...(has("api_agent") && apiAgentCenterUrl
            ? [
                  {
                      key: "api-agent",
                      label: "API 代理中心",
                      children: (
                          <section className="fastai-partner-card" aria-label="API 代理中心">
                              <h3>API 代理中心</h3>
                              <p>API 用量的代理价格、客户与结算在 API 代理中心管理，使用当前账号直接登录。</p>
                              <div>
                                  <Button type="primary" icon={<ExternalLink className="size-3.5" />} href={apiAgentCenterUrl} target="_blank" rel="noreferrer">
                                      打开 API 代理中心
                                  </Button>
                              </div>
                          </section>
                      ),
                  },
              ]
            : []),
    ];
    return (
        <>
            {partner.capabilities.length ? <p className="fastai-partner-muted">已开通：{partner.capabilities.map((item) => PARTNER_CAPABILITY_LABELS[item] ?? item).join("、")}</p> : null}
            <Tabs items={items} destroyOnHidden />
        </>
    );
}

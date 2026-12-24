"use client"

import { useState } from "react"

import { Button, Pagination, Typography } from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import type { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import type { Address, PublicClient } from "viem"
import { usePublicClient } from "wagmi"

import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { QueryKeys } from "@/config/query-keys"
import { useHooksTransaction } from "@/hooks/useHooksTransaction"
import {
  describeKycMask,
  readKycPolicyPage,
  requiresVerified,
} from "@/lib/kyc/policyCatalog"

import { CreateKycPolicyDialog } from "./CreateKycPolicyDialog"
import { Wallet, QueryError } from "./Directory"

export function KycAdminSection({
  chainId,
  factory,
}: {
  chainId: SupportedChainId
  factory: Address
}) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const publicClient = usePublicClient({ chainId })
  const tx = useHooksTransaction({
    chainId,
    admin: { kind: "kycFactory", contract: factory },
  })
  const catalog = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_POLICY_PAGE(chainId, factory, page),
    enabled: !!publicClient,
    queryFn: () =>
      readKycPolicyPage(publicClient as PublicClient, factory, page),
    refetchInterval: 30_000,
  })

  return (
    <>
      <div className="toolbar">
        <Typography component="h1" variant="title2">
          {t("admin.kyc.adminTitle")}
        </Typography>
        <Button
          variant="contained"
          disabled={!tx.canWrite || tx.send.isPending}
          onClick={() => {
            tx.send.reset()
            setCreating(true)
          }}
        >
          {t("admin.kyc.create")}
        </Button>
      </div>
      <div className="intro">
        <span>
          Policies are permanent. Lenders need every required flag and none of
          the excluded flags.
        </span>
        <AuthorityStatus tx={tx} showTransaction={!creating} />
        {catalog.isError && (
          <QueryError
            message={t("admin.kyc.listError")}
            retry={catalog.refetch}
          />
        )}
        {catalog.isPending && (
          <Typography role="status" variant="text3">
            {t("admin.kyc.loading")}
          </Typography>
        )}
      </div>
      {catalog.data && (
        <div className="sheet">
          {catalog.data.policies.length === 0 && (
            <div className="empty">{t("admin.kyc.empty")}</div>
          )}
          {!!catalog.data.policies.length && (
            <table className="opsTable" aria-label={t("admin.kyc.adminTitle")}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "27%" }}>
                    Policy
                  </th>
                  <th scope="col">{t("admin.kyc.requireAll")}</th>
                  <th scope="col">{t("admin.kyc.excludeAny")}</th>
                  <th scope="col" style={{ width: "19%" }}>
                    Borrower policy list
                  </th>
                </tr>
              </thead>
              <tbody>
                {catalog.data.policies.map(
                  ({ address, name, banks, attachmentEnabled }) => {
                    const listed = attachmentEnabled && requiresVerified(banks)
                    const required = banks.flatMap(({ bank, requiredMask }) =>
                      describeKycMask(bank, requiredMask, t),
                    )
                    const forbidden = banks.flatMap(({ bank, forbiddenMask }) =>
                      describeKycMask(bank, forbiddenMask, t),
                    )
                    return (
                      <tr key={address} className="policy">
                        <td>
                          {name || t("admin.kyc.unnamed")}
                          <Wallet address={address} compact />
                        </td>
                        <td data-label={t("admin.kyc.requireAll")}>
                          <div className="tags">
                            {required.length
                              ? required.map((flag) => (
                                  <span key={flag} className="tag blue">
                                    {flag}
                                  </span>
                                ))
                              : t("admin.kyc.none")}
                          </div>
                        </td>
                        <td data-label={t("admin.kyc.excludeAny")}>
                          <div className="tags">
                            {forbidden.length
                              ? forbidden.map((flag) => (
                                  <span key={flag} className="tag">
                                    {flag}
                                  </span>
                                ))
                              : t("admin.kyc.none")}
                          </div>
                        </td>
                        <td data-label="Borrower policy list">
                          {listed ? (
                            <span className="muted">Shown</span>
                          ) : (
                            <>
                              <span className="tag warn">Hidden</span>
                              <div className="muted">
                                {attachmentEnabled
                                  ? "Doesn’t require Verified"
                                  : "Disabled by admin"}
                              </div>
                            </>
                          )}
                        </td>
                      </tr>
                    )
                  },
                )}
              </tbody>
            </table>
          )}
          {catalog.data.pages > 1 && (
            <div className="pager">
              <span>
                Page {page} of {catalog.data.pages}
              </span>
              <Pagination
                count={catalog.data.pages}
                page={page}
                onChange={(_, nextPage) => setPage(nextPage)}
              />
            </div>
          )}
        </div>
      )}
      {creating && (
        <CreateKycPolicyDialog
          tx={tx}
          chainId={chainId}
          factory={factory}
          onClose={() => setCreating(false)}
          onDeployed={() => {
            setPage(1)
            setCreating(false)
          }}
        />
      )}
    </>
  )
}

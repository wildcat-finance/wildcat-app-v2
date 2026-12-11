"use client"

import { useState } from "react"

import {
  Box,
  Button,
  Divider,
  Link,
  Pagination,
  Stack,
  Typography,
} from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  getDeploymentAddress,
  hasDeploymentAddress,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { type Address, getAddress } from "viem"

import { AuthorityStatus } from "@/components/RoleProviders/AuthorityStatus"
import { NETWORKS_BY_ID } from "@/config/network"
import { useRoleProviderAdmin } from "@/hooks/useRoleProviderAdmin"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { describeKycMask, readKycPolicyPage } from "@/lib/kyc/policyCatalog"

import { CreateKycPolicyDialog } from "./CreateKycPolicyDialog"

function PolicyCatalog({
  chainId,
  factory,
}: {
  chainId: SupportedChainId
  factory: Address
}) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const admin = useRoleProviderAdmin(chainId, factory, "kycFactory")
  const { publicClient } = admin
  const catalog = useQuery({
    queryKey: ["kycFactory", chainId, factory, "policyPage", page],
    enabled: !!publicClient,
    queryFn: () => readKycPolicyPage(publicClient!, factory, page),
    refetchInterval: 30_000,
  })

  return (
    <Stack spacing={2}>
      <Box>
        <Button
          variant="contained"
          disabled={!admin.canWrite || admin.transaction.isPending}
          onClick={() => {
            admin.transaction.reset()
            setCreating(true)
          }}
        >
          {t("admin.kyc.create")}
        </Button>
      </Box>
      <AuthorityStatus admin={admin} showTransaction={!creating} />
      {catalog.isError && (
        <Typography role="alert" variant="text3">
          {t("admin.kyc.listError")}{" "}
          <Button
            variant="text"
            disabled={catalog.isFetching}
            onClick={() => catalog.refetch()}
          >
            {t("common.buttons.retry")}
          </Button>
        </Typography>
      )}
      {catalog.isPending && (
        <Typography role="status" variant="text3">
          {t("admin.kyc.loading")}
        </Typography>
      )}
      {catalog.data?.policies.length === 0 && (
        <Typography variant="text3">{t("admin.kyc.empty")}</Typography>
      )}
      {catalog.data && catalog.data.policies.length > 0 && (
        <Stack
          component="ul"
          spacing={2}
          divider={<Divider component="li" aria-hidden="true" />}
          sx={{ listStyle: "none", m: 0, p: 0 }}
        >
          {catalog.data.policies.map(
            ({ address, name, banks, attachmentEnabled }) => {
              const required = banks.flatMap(({ bank, requiredMask }) =>
                describeKycMask(bank, requiredMask, t),
              )
              const forbidden = banks.flatMap(({ bank, forbiddenMask }) =>
                describeKycMask(bank, forbiddenMask, t),
              )
              return (
                <Stack component="li" key={address} spacing={0.5}>
                  <Typography component="h2" variant="title3">
                    {name || t("admin.kyc.unnamed")}
                  </Typography>
                  <Link
                    variant="text3"
                    href={`${NETWORKS_BY_ID[chainId].blockExplorerUrl}/address/${address}`}
                    sx={{ width: "fit-content", overflowWrap: "anywhere" }}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {address}
                  </Link>
                  <Typography variant="text3">
                    {t("admin.kyc.requiredFlags", {
                      flags: required.join(", "),
                    })}
                  </Typography>
                  <Typography variant="text3">
                    {t("admin.kyc.forbiddenFlags", {
                      flags: forbidden.join(", ") || t("admin.kyc.none"),
                    })}
                  </Typography>
                  {!attachmentEnabled && (
                    <Typography variant="text3">
                      {t("admin.kyc.retired")}
                    </Typography>
                  )}
                </Stack>
              )
            },
          )}
        </Stack>
      )}
      {catalog.data && catalog.data.pages > 1 && (
        <Pagination
          count={catalog.data.pages}
          page={page}
          onChange={(_, nextPage) => setPage(nextPage)}
        />
      )}
      {creating && (
        <CreateKycPolicyDialog
          admin={admin}
          chainId={chainId}
          factory={factory}
          onClose={() => setCreating(false)}
          onDeployed={() => {
            setPage(1)
            setCreating(false)
          }}
        />
      )}
    </Stack>
  )
}

export function KycAdminSection() {
  const { t } = useTranslation()
  const { chainId } = useSelectedNetwork()
  return (
    <Stack spacing={3} sx={{ maxWidth: 640, py: 3 }}>
      <Typography component="h1" variant="title2">
        {t("admin.kyc.adminTitle")}
      </Typography>
      {hasDeploymentAddress(chainId, "KYCRoleProviderFactory") ? (
        <PolicyCatalog
          key={chainId}
          chainId={chainId}
          factory={getAddress(
            getDeploymentAddress(chainId, "KYCRoleProviderFactory"),
          )}
        />
      ) : (
        <Typography variant="text3">{t("admin.kyc.unsupported")}</Typography>
      )}
    </Stack>
  )
}

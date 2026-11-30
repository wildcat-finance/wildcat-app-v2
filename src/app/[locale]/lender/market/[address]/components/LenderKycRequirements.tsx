import { useCallback } from "react"

import { Box, Button, Typography } from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  getDeploymentAddress,
  kycRoleProviderV2Abi,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { getAddress, type Address, type PublicClient } from "viem"

import { readLenderKycStatus } from "@/lib/kyc/lenderPolicyStatus"
import { COLORS } from "@/theme/colors"
import { trimAddress } from "@/utils/formatters"
import { MARKET_ACCESS_SECTION } from "@/utils/marketOnboarding"

type Props = {
  chainId: SupportedChainId
  hooks: Address
  policies: Address[]
  deposits: boolean
  withdrawals: boolean
  client?: PublicClient
  account?: Address
}

export function LenderKycRequirements({
  chainId,
  hooks,
  policies,
  deposits,
  withdrawals,
  client,
  account,
}: Props) {
  const { t, i18n } = useTranslation()
  const names = useQuery({
    queryKey: ["kycPolicyNames", chainId, policies],
    enabled: !!client,
    staleTime: Infinity,
    queryFn: () =>
      client!.multicall({
        allowFailure: false,
        contracts: policies.map((address) => ({
          address,
          abi: kycRoleProviderV2Abi,
          functionName: "name" as const,
        })),
      }),
  })
  const status = useQuery({
    queryKey: ["lenderKycStatus", chainId, hooks, policies, account ?? null],
    enabled: !!client,
    queryFn: () =>
      readLenderKycStatus(
        client!,
        getAddress(getDeploymentAddress(chainId, "KYCRoleProviderFactory")),
        hooks,
        policies,
        account,
      ),
    staleTime: 0,
    refetchInterval: 30_000,
  })
  const scrollToAccess = useCallback((element: HTMLElement | null) => {
    if (element && window.location.hash === `#${MARKET_ACCESS_SECTION}`)
      element.scrollIntoView()
  }, [])
  const labels = policies.map(
    (address, i) => names.data?.[i]?.trim() || trimAddress(address),
  )
  const locale = i18n.resolvedLanguage || i18n.language || "en"
  const matches = labels.filter((_, i) => status.data?.matches?.[i])
  const policyList = new Intl.ListFormat(locale, {
    type: "disjunction",
  }).format(labels)
  let walletStatus
  if (!account) walletStatus = t("marketDetails.lender.kyc.connectToCheck")
  else if (status.isError || !client)
    walletStatus = t("marketDetails.lender.kyc.checkUnavailable")
  else if (!status.data) walletStatus = t("marketDetails.lender.kyc.checking")
  else if (matches.length)
    walletStatus = t("marketDetails.lender.kyc.walletMatches", {
      policies: new Intl.ListFormat(locale, { type: "conjunction" }).format(
        matches,
      ),
    })
  else walletStatus = t("marketDetails.lender.kyc.noMatch")

  let title = t("marketDetails.lender.kyc.forWithdrawals")
  if (deposits) {
    title = withdrawals
      ? t("marketDetails.lender.kyc.forBoth")
      : t("marketDetails.lender.kyc.forDeposits")
  }
  return (
    <Box
      component="section"
      id={MARKET_ACCESS_SECTION}
      ref={scrollToAccess}
      aria-label={title}
      sx={{
        bgcolor: COLORS.white,
        border: `1px solid ${COLORS.whiteLilac}`,
        borderRadius: { xs: "14px", md: "10px" },
        padding: "12px 16px",
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        overflowWrap: "anywhere",
      }}
    >
      <Typography component="h2" variant="text2">
        {title}
      </Typography>
      <Typography component="p" variant="text3">
        {policyList}
      </Typography>
      <Typography
        component="p"
        variant="text4"
        color={COLORS.blackRock08}
        aria-live="polite"
      >
        {walletStatus}
      </Typography>
      {!status.isError && status.data?.authorized === false && (
        <Typography component="p" variant="text4">
          {t("marketDetails.lender.kyc.authorizationPending")}
        </Typography>
      )}
      {!account && (status.isError || !client) && (
        <Typography component="p" variant="text4">
          {t("marketDetails.lender.kyc.marketCheckUnavailable")}
        </Typography>
      )}
      {client && (status.isError || names.isError) && (
        <Button
          variant="text"
          size="small"
          sx={{ alignSelf: "flex-start" }}
          onClick={() => {
            if (status.isError) status.refetch()
            if (names.isError) names.refetch()
          }}
        >
          {t("common.buttons.retry")}
        </Button>
      )}
    </Box>
  )
}

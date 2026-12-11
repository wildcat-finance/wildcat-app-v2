import { useCallback, useId, useState } from "react"

import { Box, Button, Typography } from "@mui/material"
import { useQuery } from "@tanstack/react-query"
import {
  getDeploymentAddress,
  kycRoleProviderV2Abi,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { getAddress, type Address, type PublicClient } from "viem"

import {
  readKycPolicyGaps,
  readLenderKycStatus,
} from "@/lib/kyc/lenderPolicyStatus"
import { describeKycMask } from "@/lib/kyc/policyCatalog"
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
  const [showRequirements, setShowRequirements] = useState(false)
  const detailsId = useId()
  const names = useQuery({
    queryKey: ["kycPolicyNames", chainId, policies],
    enabled: showRequirements && !!client,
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
    enabled: showRequirements && !!client,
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
    if (element && window.location.hash === `#${MARKET_ACCESS_SECTION}`) {
      setShowRequirements(true)
      element.scrollIntoView()
    }
  }, [])
  const labels = policies.map(
    (address, i) => names.data?.[i]?.trim() || trimAddress(address),
  )
  const locale = i18n.resolvedLanguage || i18n.language || "en"
  const matches = labels.filter((_, i) => status.data?.matches?.[i])
  const policyList = new Intl.ListFormat(locale, {
    type: "disjunction",
  }).format(labels)
  const unmet =
    !!account && !status.isError && !!status.data?.matches && !matches.length
  const blockNumber = status.data?.blockNumber
  const gaps = useQuery({
    queryKey: [
      "kycPolicyGaps",
      chainId,
      policies,
      account,
      blockNumber?.toString(),
    ],
    enabled: showRequirements && unmet && !!client && blockNumber !== undefined,
    staleTime: Infinity,
    queryFn: () =>
      readKycPolicyGaps(
        client!,
        getAddress(getDeploymentAddress(chainId, "KYCRegistry")),
        account!,
        policies,
        blockNumber!,
      ),
  })
  const list = new Intl.ListFormat(locale, { type: "conjunction" })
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
    >
      <Button
        variant="text"
        size="small"
        aria-expanded={showRequirements}
        aria-controls={detailsId}
        onClick={() => setShowRequirements((open) => !open)}
        sx={{
          alignSelf: "flex-start",
          justifyContent: "flex-start",
          px: 0,
          minHeight: "24px",
        }}
      >
        {t(
          showRequirements
            ? "marketDetails.lender.kyc.hideRequirements"
            : "marketDetails.lender.kyc.showRequirements",
        )}
      </Button>
      {showRequirements && (
        <Box
          id={detailsId}
          sx={{ py: 1, color: COLORS.blackRock, overflowWrap: "anywhere" }}
          aria-live="polite"
        >
          <Typography variant="text3Highlighted" component="p">
            {policyList}
          </Typography>
          <Typography variant="text3" component="p">
            {walletStatus}
          </Typography>
          {!status.isError && status.data?.authorized === false && (
            <Typography variant="text3" component="p">
              {t("marketDetails.lender.kyc.authorizationPending")}
            </Typography>
          )}
          {!account && (status.isError || !client) && (
            <Typography variant="text3" component="p">
              {t("marketDetails.lender.kyc.marketCheckUnavailable")}
            </Typography>
          )}
          {(status.isError || names.isError) && (
            <Button
              size="small"
              onClick={() => {
                if (status.isError) status.refetch()
                if (names.isError) names.refetch()
              }}
            >
              {t("common.buttons.retry")}
            </Button>
          )}
          {unmet && gaps.isPending && (
            <Typography variant="text3" component="p">
              {t("marketDetails.lender.kyc.checking")}
            </Typography>
          )}
          {unmet && gaps.isError && (
            <Typography variant="text3" component="p">
              {t("marketDetails.lender.kyc.requirementsUnavailable")}{" "}
              <Button size="small" onClick={() => gaps.refetch()}>
                {t("common.buttons.retry")}
              </Button>
            </Typography>
          )}
          {unmet &&
            gaps.data?.map((rules, i) => {
              const missing = rules.flatMap(({ bank, missing: mask }) =>
                describeKycMask(bank, mask, t),
              )
              const forbidden = rules.flatMap(({ bank, forbidden: mask }) =>
                describeKycMask(bank, mask, t),
              )
              return (
                <Box key={policies[i]} sx={{ py: "4px" }}>
                  <Typography variant="text3Highlighted" component="p">
                    {labels[i]}
                  </Typography>
                  {!!missing.length && (
                    <Typography variant="text3" component="p">
                      {t("marketDetails.lender.kyc.missing", {
                        flags: list.format(missing),
                      })}
                    </Typography>
                  )}
                  {!!forbidden.length && (
                    <Typography variant="text3" component="p">
                      {t("marketDetails.lender.kyc.forbidden", {
                        flags: list.format(forbidden),
                      })}
                    </Typography>
                  )}
                </Box>
              )
            })}
        </Box>
      )}
    </Box>
  )
}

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

import ShieldIcon from "@/assets/icons/verificationShieldLarge_icon.svg"
import BannerBackground from "@/assets/pictures/verificationPendingCard_bg.png"
import {
  readKycPolicyGaps,
  readLenderKycStatus,
} from "@/lib/kyc/lenderPolicyStatus"
import { describeKycMask } from "@/lib/kyc/policyCatalog"
import { COLORS } from "@/theme/colors"
import { trimAddress } from "@/utils/formatters"
import { MARKET_ACCESS_SECTION } from "@/utils/marketOnboarding"

const actionStyle = {
  position: "relative",
  flexShrink: 0,
  minHeight: "28px",
  padding: "6px 12px",
  borderRadius: "28px",
  color: COLORS.blackRock,
  backgroundColor: COLORS.white,
  boxShadow: "none",
  "&:hover, &.Mui-focusVisible": {
    backgroundColor: COLORS.whiteLilac,
    boxShadow: "none",
  },
  "&.Mui-focusVisible": {
    outline: `2px solid ${COLORS.white}`,
    outlineOffset: "2px",
  },
}

type Props = {
  chainId: SupportedChainId
  hooks: Address
  policies: Address[]
  deposits: boolean
  withdrawals: boolean
  client?: PublicClient
  account?: Address
  onConnect?: () => void
}

export function LenderKycRequirements({
  chainId,
  hooks,
  policies,
  deposits,
  withdrawals,
  client,
  account,
  onConnect,
}: Props) {
  const { t, i18n } = useTranslation()
  const [showRequirements, setShowRequirements] = useState(false)
  const detailsId = useId()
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
  let action:
    | { label: string; onClick: () => void; disclosure?: boolean }
    | undefined
  if (client && (status.isError || names.isError)) {
    action = {
      label: t("common.buttons.retry"),
      onClick: () => {
        if (status.isError) status.refetch()
        if (names.isError) names.refetch()
      },
    }
  } else if (!account && onConnect) {
    action = { label: t("common.labels.connectWallet"), onClick: onConnect }
  } else if (account && (unmet || matches.length > 0)) {
    action = {
      label: t(
        showRequirements
          ? "marketDetails.lender.kyc.hideRequirements"
          : "marketDetails.lender.kyc.showRequirements",
      ),
      onClick: () => setShowRequirements((open) => !open),
      disclosure: true,
    }
  }
  return (
    <Box
      component="section"
      id={MARKET_ACCESS_SECTION}
      ref={scrollToAccess}
      aria-label={title}
    >
      <Box
        sx={{
          position: "relative",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          gap: { xs: "8px", md: "12px" },
          width: "100%",
          boxSizing: "border-box",
          padding: { xs: "12px", md: "12px 20px" },
          borderRadius: { xs: "16px", md: "40px" },
          bgcolor: COLORS.bunker,
          color: COLORS.white,
          overflowWrap: "anywhere",
        }}
      >
        <Box
          aria-hidden="true"
          sx={{
            position: "absolute",
            inset: 0,
            overflow: "hidden",
            pointerEvents: "none",
            "&::before": {
              content: '""',
              position: "absolute",
              left: "calc(50% - 81.41px)",
              top: "calc(50% + 893.07px)",
              width: "2093.158px",
              height: "1039.038px",
              transform: "translate(-50%, -50%) rotate(88.12deg)",
              opacity: 0.5,
              backgroundImage: `url(${BannerBackground.src})`,
              backgroundSize: "100% 113.16%",
              backgroundPosition: "left top",
              backgroundRepeat: "no-repeat",
            },
          }}
        />
        <Box sx={{ position: "relative", display: "flex", flexShrink: 0 }}>
          <ShieldIcon aria-hidden="true" />
        </Box>
        <Box
          sx={{
            position: "relative",
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: "2px",
          }}
        >
          <Typography component="h2" variant="text2" color="inherit">
            {title}
          </Typography>
          {(!matches.length || status.isError) && (
            <Typography component="p" variant="text4" color="inherit">
              {policyList}
            </Typography>
          )}
          <Typography
            component="p"
            variant="text4"
            color="inherit"
            sx={{ opacity: 0.85 }}
            aria-live="polite"
          >
            {walletStatus}
          </Typography>
          {!status.isError && status.data?.authorized === false && (
            <Typography component="p" variant="text4" color="inherit">
              {t("marketDetails.lender.kyc.authorizationPending")}
            </Typography>
          )}
          {!account && (status.isError || !client) && (
            <Typography component="p" variant="text4" color="inherit">
              {t("marketDetails.lender.kyc.marketCheckUnavailable")}
            </Typography>
          )}
        </Box>
        {action && (
          <Button
            variant="contained"
            size="small"
            sx={actionStyle}
            aria-expanded={action.disclosure ? showRequirements : undefined}
            aria-controls={action.disclosure ? detailsId : undefined}
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        )}
      </Box>
      {account && showRequirements && !status.isError && (
        <Box
          id={detailsId}
          sx={{
            px: 2,
            py: 1,
            mt: "4px",
            bgcolor: COLORS.white,
            border: `1px solid ${COLORS.whiteLilac}`,
            borderRadius: "14px",
            overflowWrap: "anywhere",
          }}
          aria-live="polite"
        >
          {matches.length > 0 && (
            <Typography variant="text3" component="p">
              {policyList}
            </Typography>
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

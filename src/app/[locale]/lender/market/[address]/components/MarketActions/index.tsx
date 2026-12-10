import * as React from "react"

import { Box, Button, Divider, SvgIcon, Typography } from "@mui/material"
import {
  DepositStatus,
  MarketAccount,
  QueueWithdrawalStatus,
} from "@wildcatfi/wildcat-sdk"
import humanizeDuration from "humanize-duration"
import Link from "next/link"
import { useTranslation } from "react-i18next"
import { useAccount } from "wagmi"

import { LenderMlaModal } from "@/app/[locale]/lender/market/[address]/components/MarketActions/LenderMlaModal"
import { TransactionsContainer } from "@/app/[locale]/lender/market/[address]/components/MarketActions/styles"
import { ClaimModal } from "@/app/[locale]/lender/market/[address]/components/Modals/ClaimModal"
import { DepositModal } from "@/app/[locale]/lender/market/[address]/components/Modals/DepositModal"
import { WithdrawModal } from "@/app/[locale]/lender/market/[address]/components/Modals/WithdrawModal"
import { useAddToken } from "@/app/[locale]/lender/market/[address]/hooks/useAddToken"
import TelegramIcon from "@/assets/icons/telegram_icon.svg"
import { MarketMoreMenu } from "@/components/MarketMoreMenu"
import { MarketTelegramButton } from "@/components/MarketTelegramButton"
import { PeriodicWithdrawalScheduleCard } from "@/components/PeriodicWithdrawalScheduleCard"
import { PeriodicWithdrawalWindowBanner } from "@/components/PeriodicWithdrawalWindowBanner"
import { RevolvingAprCurve } from "@/components/RevolvingAprCurve"
import { toastError } from "@/components/Toasts"
import { TransactionBlock } from "@/components/TransactionBlock"
import { EXTERNAL_LINKS } from "@/constants/external-links"
import { WITHDRAWAL_UNAVAILABLE_KEY } from "@/constants/i18nKeys"
import { useDepositAgreementGate } from "@/hooks/useDepositAgreementGate"
import { useEthersProvider } from "@/hooks/useEthersSigner"
import { useLivePeriodicNowSeconds } from "@/hooks/useLiveNowSeconds"
import { useMarketMla } from "@/hooks/useMarketMla"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useWrapperAccountState } from "@/hooks/wrapper/useWrapperAccountState"
import { useAppDispatch } from "@/store/hooks"
import {
  LenderMarketSections,
  setSection,
} from "@/store/slices/lenderMarketRoutingSlice/lenderMarketRoutingSlice"
import { COLORS } from "@/theme/colors"
import { formatTokenWithCommas } from "@/utils/formatters"
import { isRevolvingAprMarket } from "@/utils/marketApr"
import {
  acceptsKycForDeposit,
  acceptsKycForWithdrawal,
} from "@/utils/marketCapabilities"
import { isPeriodicWithdrawalWindowClosed } from "@/utils/periodicWithdrawalWindow"

import { MarketActionsProps } from "./interface"
import { getMarketActionRows } from "./transactionRows"
import { useFaucet } from "../../hooks/useFaucet"
import { resolveLenderWithdrawalActionState } from "../../utils"

const DepositStatusContainer = {
  maxWidth: "200px",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  gap: "6px",
}

const FaucetButton = ({ marketAccount }: { marketAccount: MarketAccount }) => {
  const { t } = useTranslation()
  const {
    mutate: faucet,
    isPending: isFauceting,
    isSuccess,
  } = useFaucet(marketAccount)

  if (isSuccess) return null

  return (
    <Button
      disabled={isFauceting}
      variant="contained"
      size="large"
      sx={{ width: "152px" }}
      onClick={() => faucet()}
    >
      {isFauceting
        ? t("marketDetails.lender.faucet.requesting")
        : t("marketDetails.lender.faucet.button")}
    </Button>
  )
}

export const MarketActions = ({
  marketAccount,
  withdrawals,
  accessState,
  wrapper,
  hasWrapper,
  borrowerPenaltyWarningState,
  refreshBorrowerPenaltyWarning,
  isLiveMarketReady,
  isMarketDefaulted,
  isDefaultStatusUnknown,
  verifiedOnly,
  kycRequirements,
  verificationPrompt,
}: MarketActionsProps) => {
  const { t } = useTranslation()
  const { market } = marketAccount
  const isRevolving = isRevolvingAprMarket(market)
  const isPeriodic = Boolean(market.periodicHooksConfig)
  const { isTestnet } = useSelectedNetwork()
  const { address } = useAccount()
  const { publicClient } = useEthersProvider({ chainId: market.chainId })
  const { data: wrapperAccountState } = useWrapperAccountState(
    market.chainId,
    wrapper,
    address,
    publicClient,
  )

  const smallestTokenAmountValue = market.marketToken.parseAmount("0.00001")
  const wrappedCap =
    hasWrapper && wrapper ? wrapperAccountState?.limits?.maxWithdraw : undefined
  const hasWrappedPosition =
    !!wrappedCap && wrappedCap.gte(smallestTokenAmountValue)
  const wrappedAvailable = hasWrappedPosition ? wrappedCap : undefined
  const combinedAvailable = wrappedAvailable
    ? marketAccount.marketBalance.add(wrappedAvailable)
    : marketAccount.marketBalance

  const { data: mla, isLoading: mlaLoading } = useMarketMla(
    market.address,
    market.chainId,
  )
  const agreementGate = useDepositAgreementGate({
    marketAddress: market.address,
    chainId: market.chainId,
    generation: market.provenance?.generation,
  })

  const { canAddToken, handleAddToken, isAddingToken } = useAddToken(
    market?.marketToken,
  )

  const hideDeposit =
    market.isClosed ||
    marketAccount.maximumDeposit.eq(0) ||
    marketAccount.depositAvailability !== DepositStatus.Ready

  const kycDepositDenied =
    marketAccount.depositAvailability === DepositStatus.RequiresAccess &&
    acceptsKycForDeposit(market)
  const showFaucet =
    hideDeposit &&
    !kycDepositDenied &&
    isTestnet &&
    market.underlyingToken.isMock &&
    marketAccount.underlyingBalance.eq(0)

  // The live tick re-evaluates the recurring schedule so the action becomes
  // available at the window boundary without waiting for a data refetch.
  const nowSec = useLivePeriodicNowSeconds(market)
  const periodicWindowClosed = isPeriodicWithdrawalWindowClosed(market, nowSec)
  const withdrawalActionState = resolveLenderWithdrawalActionState({
    accessState,
    hasMarketAccount: true,
    hasMarketBalance: combinedAvailable.gt(0),
    withdrawalAvailability: marketAccount.withdrawalAvailability,
    periodicWindowClosed,
  })
  let withdrawalUnavailableText
  if (withdrawalActionState !== "ready") {
    withdrawalUnavailableText =
      withdrawalActionState === "requires-access" &&
      acceptsKycForWithdrawal(market)
        ? t("marketDetails.lender.kyc.lenderHint")
        : t(WITHDRAWAL_UNAVAILABLE_KEY[withdrawalActionState])
  }

  const ongoingCount = (
    withdrawals.activeWithdrawal ? [withdrawals.activeWithdrawal] : []
  ).flatMap((b) => b.requests).length

  const isClaimableZero = withdrawals.totalClaimableAmount.eq(0)

  const isOngoingWDsZero = ongoingCount === 0

  const outstandingCount = (
    withdrawals?.expiredPendingWithdrawals ?? []
  ).flatMap((b) =>
    b.requests.filter((wd) => wd.getNormalizedAmountOwed(b.batch).gt(0)),
  ).length

  const isOutstandingZero = outstandingCount === 0

  const dispatch = useAppDispatch()
  const handleChangeSection = () => {
    dispatch(setSection(LenderMarketSections.REQUESTS))
  }

  const getWithdrawalsStatus = () => {
    const parts: string[] = []

    if (!isOngoingWDsZero) {
      parts.push(
        t("marketDetails.lender.withdrawalsAlert.title.ongoing", {
          count: ongoingCount,
        }),
      )
    }

    if (!isOutstandingZero) {
      parts.push(
        t("marketDetails.lender.withdrawalsAlert.title.outstanding", {
          count: outstandingCount,
        }),
      )
    }

    if (!isClaimableZero) {
      parts.push(
        t("marketDetails.lender.withdrawalsAlert.title.claim", {
          claimableAmount: `${formatTokenWithCommas(
            withdrawals.totalClaimableAmount,
          )} ${market.underlyingToken.symbol}`,
        }),
      )
    }

    if (parts.length === 0) {
      return t("marketDetails.lender.withdrawalsAlert.title.noClaim")
    }

    return parts.join(" · ")
  }

  const isTooSmallMarketBalance: boolean =
    combinedAvailable.lt(smallestTokenAmountValue) && !combinedAvailable.eq(0)

  const { depositRows, withdrawRows } = getMarketActionRows(marketAccount, {
    walletBalance: t(
      "marketDetails.lender.transactions.deposit.rows.walletBalance",
    ),
    minimumDeposit: t(
      "marketDetails.lender.transactions.deposit.rows.minimumDeposit",
    ),
    withdrawalCycle: t("marketDetails.lender.transactions.withdraw.rows.cycle"),
    gracePeriod: t(
      "marketDetails.lender.transactions.withdraw.rows.gracePeriod",
    ),
    schedule: t("marketDetails.lender.transactions.withdraw.rows.schedule"),
    formatScheduleValue: (window, period) =>
      t("marketDetails.lender.transactions.withdraw.rows.scheduleValue", {
        window,
        period,
      }),
    formatAprAfterDepositLabel: (amount, symbol) =>
      t("marketDetails.lender.transactions.deposit.rows.aprAfterDeposit", {
        amount,
        symbol,
      }),
  })

  if (kycRequirements) {
    const deposit = acceptsKycForDeposit(market)
    const accessRows = deposit ? depositRows : withdrawRows
    accessRows.push({
      label: t(
        deposit
          ? "marketParameters.depositAccess.label"
          : "marketParameters.withdrawalAccess.label",
      ),
      value: t(
        verifiedOnly ? "common.kyc.verifiedLenders" : "borrower.kyc.policies",
      ),
      details: kycRequirements,
    })
  }

  return (
    <>
      <Box display="flex" columnGap="6px" flexWrap="wrap" rowGap="6px">
        <Button
          variant="outlined"
          color="secondary"
          size="small"
          sx={{ height: "28px" }}
          onClick={() => handleAddToken()}
          disabled={isAddingToken && canAddToken}
        >
          {t("marketDetails.lender.buttons.addToken")}
        </Button>

        <LenderMlaModal mla={mla} isLoading={mlaLoading} />

        <MarketTelegramButton />

        <MarketMoreMenu market={market} />
      </Box>

      <Divider sx={{ margin: "32px 0" }} />

      <Box sx={{ width: "100%", minWidth: 0 }}>
        <Box sx={TransactionsContainer}>
          {accessState === "authorized" && (
            <TransactionBlock
              title={t("marketDetails.lender.transactions.deposit.title")}
              tooltip={t("marketDetails.lender.transactions.deposit.tooltip")}
              amount={formatTokenWithCommas(marketAccount.maximumDeposit)}
              asset={market.underlyingToken.symbol}
              status={
                kycDepositDenied
                  ? t("marketDetails.lender.kyc.lenderHint")
                  : undefined
              }
              extraContent={
                isRevolving ? <RevolvingAprCurve market={market} /> : undefined
              }
              rows={depositRows}
            >
              {(() => {
                if (verificationPrompt) {
                  return (
                    <Button
                      size="small"
                      variant="contained"
                      color="secondary"
                      disabled
                    >
                      {t(
                        verificationPrompt === "pending"
                          ? "common.kyc.inProgress"
                          : "common.kyc.required",
                      )}
                    </Button>
                  )
                }
                if (showFaucet) {
                  return <FaucetButton marketAccount={marketAccount} />
                }
                if (hideDeposit) return null

                if (agreementGate.state === "loading") {
                  return (
                    <Box sx={DepositStatusContainer}>
                      <Typography variant="text3" color={COLORS.santasGrey}>
                        {t("marketDetails.lender.agreementGate.loading")}
                      </Typography>
                    </Box>
                  )
                }

                if (agreementGate.state === "error") {
                  return (
                    <Box sx={DepositStatusContainer}>
                      <Typography variant="text3" color={COLORS.santasGrey}>
                        {t("marketDetails.lender.couldnTLoadAgreementData")}
                      </Typography>
                      <Button
                        variant="contained"
                        size="small"
                        sx={{ alignSelf: "flex-start" }}
                        onClick={() => {
                          toastError(
                            t("marketDetails.lender.agreementGate.retryToast"),
                          )
                          agreementGate.retry().catch(() => undefined)
                        }}
                      >
                        {t("marketDetails.lender.retryAgreementData")}
                      </Button>
                    </Box>
                  )
                }

                if (agreementGate.state === "requires-borrower-mla-selection") {
                  return (
                    <Box sx={DepositStatusContainer}>
                      <Typography variant="text3" sx={{ fontWeight: 600 }}>
                        {t("marketDetails.lender.agreementSelectionRequired")}
                      </Typography>
                      <Typography variant="text4" color={COLORS.santasGrey}>
                        {t("marketDetails.lender.borrowerMustCompleteMarketS")}
                      </Typography>
                    </Box>
                  )
                }

                if (agreementGate.state === "requires-mla-signature") {
                  return (
                    <Box sx={DepositStatusContainer}>
                      <Typography variant="text3" sx={{ fontWeight: 600 }}>
                        {t(
                          "marketDetails.lender.loanAgreementSignatureRequired",
                        )}
                      </Typography>
                      <Typography variant="text4" color={COLORS.santasGrey}>
                        {t("marketDetails.lender.signMlaBeforeDepositingInto")}
                      </Typography>
                    </Box>
                  )
                }

                return (
                  <DepositModal
                    marketAccount={marketAccount}
                    borrowerPenaltyWarningState={borrowerPenaltyWarningState}
                    refreshBorrowerPenaltyWarning={
                      refreshBorrowerPenaltyWarning
                    }
                    isMarketDefaulted={isMarketDefaulted}
                    isDefaultStatusUnknown={isDefaultStatusUnknown}
                  />
                )
              })()}
            </TransactionBlock>
          )}

          <TransactionBlock
            title={t("marketDetails.lender.transactions.withdraw.title")}
            tooltip={t(
              market.periodicHooksConfig
                ? "marketDetails.lender.transactions.withdraw.periodicTooltip"
                : "marketDetails.lender.transactions.withdraw.tooltip",
            )}
            amount={
              isTooSmallMarketBalance
                ? `< 0.00001`
                : formatTokenWithCommas(combinedAvailable)
            }
            asset={market.underlyingToken.symbol}
            subtitle={
              hasWrappedPosition && wrappedAvailable
                ? t("marketDetails.lender.transactions.withdraw.split", {
                    direct: formatTokenWithCommas(marketAccount.marketBalance),
                    wrapped: formatTokenWithCommas(wrappedAvailable),
                  })
                : undefined
            }
            status={
              isPeriodic &&
              (withdrawalActionState === "withdrawal-window-closed" ||
                withdrawalActionState === "no-balance")
                ? undefined
                : withdrawalUnavailableText
            }
            extraContent={
              isPeriodic ? (
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <PeriodicWithdrawalWindowBanner
                    market={market}
                    openSubtitleMode="nextWindow"
                  />

                  {periodicWindowClosed && (
                    <Box
                      sx={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-start",
                        gap: "8px",
                      }}
                    >
                      <Typography
                        sx={{
                          fontSize: "12px",
                          lineHeight: "16px",
                          fontWeight: 600,
                          color: COLORS.blackRock,
                        }}
                      >
                        {t(
                          "marketDetails.lender.transactions.withdraw.periodicWindow.whyClosedTitle",
                        )}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: "12px",
                          lineHeight: "18px",
                          fontWeight: 500,
                          color: COLORS.manate,
                        }}
                      >
                        {t(
                          "marketDetails.lender.transactions.withdraw.periodicWindow.whyClosedBody",
                        )}
                      </Typography>
                      <Button
                        component={Link}
                        href={EXTERNAL_LINKS.TELEGRAM_BOT}
                        target="_blank"
                        rel="noopener noreferrer"
                        variant="contained"
                        size="small"
                        sx={{
                          backgroundColor: COLORS.ultramarineBlue,
                          color: COLORS.white,
                          borderRadius: "8px",
                          padding: "6px 14px",
                          fontSize: "12px",
                          lineHeight: "16px",
                          fontWeight: 600,
                          textTransform: "none",
                          boxShadow: "none",
                          gap: "6px",
                          "&:hover": {
                            backgroundColor: COLORS.blueRibbon,
                            boxShadow: "none",
                          },
                        }}
                      >
                        {t(
                          "marketDetails.lender.transactions.withdraw.periodicWindow.remindMeInBot",
                        )}
                        <SvgIcon
                          aria-hidden="true"
                          sx={{
                            fontSize: "14px",
                            "& path": { fill: COLORS.white },
                          }}
                        >
                          <TelegramIcon />
                        </SvgIcon>
                      </Button>
                    </Box>
                  )}
                </Box>
              ) : undefined
            }
            rows={withdrawRows}
          >
            {(() => {
              if (withdrawalActionState === "ready") {
                return (
                  <WithdrawModal
                    marketAccount={marketAccount}
                    wrapper={wrapper}
                    hasWrapper={hasWrapper}
                  />
                )
              }
              if (
                isPeriodic &&
                withdrawalActionState === "withdrawal-window-closed"
              ) {
                return (
                  <Button
                    variant="contained"
                    size="large"
                    disabled
                    sx={{ width: "152px" }}
                  >
                    {t("marketDetails.lender.transactions.withdraw.button")}
                  </Button>
                )
              }
              return null
            })()}
          </TransactionBlock>
        </Box>

        {isPeriodic && (
          <Box sx={{ marginTop: "12px" }}>
            <PeriodicWithdrawalScheduleCard market={market} />
          </Box>
        )}

        <Box
          sx={{
            width: "100%",
            boxSizing: "border-box",
            marginTop: "12px",
            padding: "10px 12px",
            borderRadius: "12px",
            border: `1px solid ${COLORS.iron}`,
            backgroundColor: COLORS.white,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <Box sx={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            <Typography
              variant="text2"
              sx={{ fontWeight: 500, color: COLORS.blackRock }}
            >
              {getWithdrawalsStatus()}
            </Typography>
            {isClaimableZero && (
              <Typography variant="text4" color={COLORS.santasGrey}>
                {t("marketDetails.lender.withdrawalsAlert.subtitle")}
              </Typography>
            )}
          </Box>

          {(!isOngoingWDsZero || !isClaimableZero) && (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                flexShrink: 0,
              }}
            >
              {!isOngoingWDsZero && (
                <Button
                  variant="contained"
                  color="secondary"
                  size="small"
                  sx={{ width: "fit-content" }}
                  onClick={handleChangeSection}
                >
                  {t("common.buttons.goToWithdrawals")}
                </Button>
              )}

              {!isClaimableZero && (
                <ClaimModal market={market} withdrawals={withdrawals} />
              )}
            </Box>
          )}
        </Box>

        <Divider sx={{ margin: "28px 0" }} />
      </Box>
    </>
  )
}

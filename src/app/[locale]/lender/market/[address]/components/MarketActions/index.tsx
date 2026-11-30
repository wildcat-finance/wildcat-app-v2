import * as React from "react"

import { Box, Button, Divider, Typography } from "@mui/material"
import {
  DepositStatus,
  MarketAccount,
  QueueWithdrawalStatus,
} from "@wildcatfi/wildcat-sdk"
import humanizeDuration from "humanize-duration"
import { useTranslation } from "react-i18next"
import { useAccount } from "wagmi"

import { LenderMlaModal } from "@/app/[locale]/lender/market/[address]/components/MarketActions/LenderMlaModal"
import { TransactionsContainer } from "@/app/[locale]/lender/market/[address]/components/MarketActions/styles"
import { ClaimModal } from "@/app/[locale]/lender/market/[address]/components/Modals/ClaimModal"
import { DepositModal } from "@/app/[locale]/lender/market/[address]/components/Modals/DepositModal"
import { WithdrawModal } from "@/app/[locale]/lender/market/[address]/components/Modals/WithdrawModal"
import { useAddToken } from "@/app/[locale]/lender/market/[address]/hooks/useAddToken"
import { MarketMoreMenu } from "@/components/MarketMoreMenu"
import { MarketTelegramButton } from "@/components/MarketTelegramButton"
import { PeriodicWithdrawalCycle } from "@/components/PeriodicWithdrawalCycle"
import { PeriodicWithdrawalWindowNotice } from "@/components/PeriodicWithdrawalWindowNotice"
import { RevolvingAprCurve } from "@/components/RevolvingAprCurve"
import { toastError } from "@/components/Toasts"
import { TransactionBlock } from "@/components/TransactionBlock"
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
  const showIndicators = Boolean(market.periodicHooksConfig) || isRevolving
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

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: showIndicators
            ? "minmax(0, 1fr) 32.3cqw"
            : "minmax(0, 1fr)",
          width: showIndicators ? "calc(100% + 32.3cqw)" : "100%",
          alignItems: "center",
        }}
      >
        <Box sx={{ gridColumn: 1, minWidth: 0 }}>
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
                              t(
                                "marketDetails.lender.agreementGate.retryToast",
                              ),
                            )
                            agreementGate.retry().catch(() => undefined)
                          }}
                        >
                          {t("marketDetails.lender.retryAgreementData")}
                        </Button>
                      </Box>
                    )
                  }

                  if (
                    agreementGate.state === "requires-borrower-mla-selection"
                  ) {
                    return (
                      <Box sx={DepositStatusContainer}>
                        <Typography variant="text3" sx={{ fontWeight: 600 }}>
                          {t("marketDetails.lender.agreementSelectionRequired")}
                        </Typography>
                        <Typography variant="text4" color={COLORS.santasGrey}>
                          {t(
                            "marketDetails.lender.borrowerMustCompleteMarketS",
                          )}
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
                          {t(
                            "marketDetails.lender.signMlaBeforeDepositingInto",
                          )}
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
                      direct: formatTokenWithCommas(
                        marketAccount.marketBalance,
                      ),
                      wrapped: formatTokenWithCommas(wrappedAvailable),
                    })
                  : undefined
              }
              status={withdrawalUnavailableText}
              rows={withdrawRows}
            >
              {withdrawalActionState === "ready" && (
                <WithdrawModal
                  marketAccount={marketAccount}
                  wrapper={wrapper}
                  hasWrapper={hasWrapper}
                />
              )}
            </TransactionBlock>
          </Box>
        </Box>

        {showIndicators && (
          <Box
            component="aside"
            sx={{
              gridColumn: 2,
              padding: "0 24px",
              display: "flex",
              justifyContent: "center",
              minWidth: 0,
            }}
          >
            {market.periodicHooksConfig ? (
              <Box
                sx={{
                  width: "100%",
                  maxWidth: isRevolving ? "280px" : "340px",
                }}
              >
                <PeriodicWithdrawalCycle market={market} />
              </Box>
            ) : (
              <RevolvingAprCurve market={market} />
            )}
          </Box>
        )}

        <Box sx={{ gridColumn: 1, alignSelf: "start" }}>
          {periodicWindowClosed && !combinedAvailable.raw.isZero() && (
            <PeriodicWithdrawalWindowNotice
              market={market}
              sx={{ marginTop: "12px" }}
            />
          )}
          <Divider sx={{ margin: "32px 0 40px" }} />

          <Box width="100%" display="flex" flexDirection="column">
            <Typography variant="title3">{getWithdrawalsStatus()}</Typography>
            {isClaimableZero && (
              <Typography
                variant="text3"
                color={COLORS.santasGrey}
                marginTop="8px"
              >
                {t("marketDetails.lender.withdrawalsAlert.subtitle")}
              </Typography>
            )}

            {(!isOngoingWDsZero || !isClaimableZero) && (
              <Box
                sx={{
                  height: "27.95px",
                  display: "flex",
                  gap: "6px",
                  marginTop: "24px",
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

          <Divider sx={{ margin: "40px 0 32px" }} />
        </Box>

        {market.periodicHooksConfig && isRevolving && (
          <Box
            component="aside"
            sx={{
              gridColumn: 2,
              alignSelf: "start",
              padding: "16px 24px 24px",
              display: "flex",
              justifyContent: "center",
              minWidth: 0,
            }}
          >
            <Box
              sx={{
                width: "100%",
                maxWidth: "320px",
                borderTop: `1px solid ${COLORS.whiteLilac}`,
                paddingTop: "20px",
              }}
            >
              <RevolvingAprCurve market={market} />
            </Box>
          </Box>
        )}
      </Box>
    </>
  )
}

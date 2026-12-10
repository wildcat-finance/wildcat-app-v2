import * as React from "react"

import { Box, Button, Divider, Tooltip, Typography } from "@mui/material"
import {
  PeriodicAprSettlementStatus,
  HooksKind,
  MarketVersion,
} from "@wildcatfi/wildcat-sdk"
import humanizeDuration from "humanize-duration"
import Link from "next/link"
import { useTranslation } from "react-i18next"

import { useGetBorrowerMarkets } from "@/app/[locale]/borrower/hooks/getMaketsHooks/useGetBorrowerMarkets"
import {
  DefaultedMarketLink,
  MarketDefaultNotice,
} from "@/app/[locale]/borrower/market/[address]/components/MarketDefaultNotice"
import { MaturityModal } from "@/app/[locale]/borrower/market/[address]/components/Modals/MaturityModal"
import { MinimumDepositModal } from "@/app/[locale]/borrower/market/[address]/components/Modals/MinimumDepositModal"
import { getMarketAprCopy } from "@/components/market-implementation-variants"
import { MarketMoreMenu } from "@/components/MarketMoreMenu"
import { MarketTelegramButton } from "@/components/MarketTelegramButton"
import { PeriodicNoticeBanner } from "@/components/PeriodicNoticeBanner"
import { PeriodicWithdrawalWindowBanner } from "@/components/PeriodicWithdrawalWindowBanner"
import { TransactionBlock } from "@/components/TransactionBlock"
import { TransactionBlockRow } from "@/components/TransactionBlock/interface"
import { EXTERNAL_LINKS } from "@/constants/external-links"
import { useDefaultedMarkets } from "@/hooks/useDefaultedMarkets"
import { useLivePeriodicNowSeconds } from "@/hooks/useLiveNowSeconds"
import { useAppDispatch } from "@/store/hooks"
import {
  setCheckBlock,
  setSidebarHighlightState,
} from "@/store/slices/highlightSidebarSlice/highlightSidebarSlice"
import { COLORS } from "@/theme/colors"
import { hasManuallyDisabledMarketActions } from "@/utils/constants"
import { dayjs } from "@/utils/dayjs"
import {
  formatBps,
  formatTokenWithCommas,
  MARKET_PARAMS_DECIMALS,
  trimAddress,
} from "@/utils/formatters"
import { getMarketAprDisplayBips } from "@/utils/marketApr"
import {
  getFixedTermHooksConfig,
  isFixedTermMarket,
  isHooksManagedMarket,
} from "@/utils/marketCapabilities"
import { getAprChangeError } from "@/utils/marketParameterChanges"
import { getPendingPeriodicAprChange } from "@/utils/periodicApr"
import {
  formatShortPeriodicWindowDateUtc,
  getPeriodicWindowTiming,
} from "@/utils/periodicWithdrawalWindow"

import { MarketTransactionsProps } from "./interface"
import { MarketTxContainer, MarketTxUpperButtonsContainer } from "./style"
import {
  usePeriodicAprSettlementQuote,
  useSettleAndApplyPendingApr,
} from "../../hooks/useSettleAndApplyPendingApr"
import { AprModal } from "../Modals/AprModal"
import { BorrowModal } from "../Modals/BorrowModal"
import { CapacityModal } from "../Modals/CapacityModal"
import { RecoverUnderlyingModal } from "../Modals/RecoverUnderlyingModal"
import { RepayModal } from "../Modals/RepayModal"

export const MarketTransactions = ({
  market,
  marketAccount,
  withdrawals,
  holdTheMarket,
}: MarketTransactionsProps) => {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const [, setPendingAprTxHash] = React.useState<string | undefined>()
  const {
    mutate: settleAndApplyPendingApr,
    isPending: isPendingAprSettlement,
    isSuccess: isAprSettlementSuccess,
  } = useSettleAndApplyPendingApr(marketAccount, setPendingAprTxHash)
  // Session-scoped dismissals: the pending banner re-appears when its state
  // changes (key includes the notice kind) or on a fresh proposal.
  const [dismissedAprNoticeKey, setDismissedAprNoticeKey] = React.useState<
    string | null
  >(null)
  const [isAppliedNoticeDismissed, setIsAppliedNoticeDismissed] =
    React.useState(false)

  const { isDefaulted, defaultedMarketsOfBorrower } = useDefaultedMarkets(
    market.chainId,
  )
  const defaultStatus = isDefaulted(market.address)
  const isMarketDefaulted = defaultStatus === true
  const otherDefaultedAddresses = defaultedMarketsOfBorrower(
    market.borrower,
  ).filter((address) => address !== market.address.toLowerCase())

  const { data: borrowerMarkets } = useGetBorrowerMarkets(
    market.borrower as `0x${string}`,
    market.chainId,
  )
  const otherDefaultedMarkets: DefaultedMarketLink[] =
    otherDefaultedAddresses.map((address) => ({
      address,
      name:
        borrowerMarkets?.find(
          (borrowerMarket) => borrowerMarket.address.toLowerCase() === address,
        )?.name ?? trimAddress(address),
      chainId: market.chainId,
    }))

  const disableRepay = market.isClosed
  const hideBorrow =
    market.isClosed ||
    (!isMarketDefaulted &&
      (market?.isDelinquent ||
        (marketAccount && marketAccount.market.borrowableAssets.raw.isZero())))
  const disableBorrow =
    hideBorrow ||
    defaultStatus !== false ||
    hasManuallyDisabledMarketActions(market.borrower)

  const fixedTermHooksConfig = getFixedTermHooksConfig(market)
  const isFixedTerm = isFixedTermMarket(market)

  const isAllowTermReduction =
    fixedTermHooksConfig?.allowTermReduction && market.isInFixedTerm

  const allowSetMinDeposit =
    isHooksManagedMarket(market) &&
    (market.hooksConfig?.flags.useOnDeposit ?? false)

  const smallestTokenAmountValue = market.underlyingToken.parseAmount(
    "0.00001".replace(/,/g, ""),
  )

  const isTooSmallOutstandingDebt: boolean =
    market.outstandingDebt.lt(smallestTokenAmountValue) &&
    !market.outstandingDebt.eq(0)

  const ongoingWDs = withdrawals.activeWithdrawal?.requests.length ?? 0

  const isOngoingWDsZero = ongoingWDs === 0

  const tempRatiosDiffer =
    market.temporaryReserveRatio &&
    market.reserveRatioBips !== market.originalReserveRatioBips

  // Ticks while the periodic schedule is live so the pending-APR banner
  // (response-window elapsed, Execute enablement) flips without a refetch.
  const nowSec = useLivePeriodicNowSeconds(market)
  const tempRatioExpired =
    tempRatiosDiffer && market.temporaryReserveRatioExpiry < nowSec

  const hasTempReserveRatio = tempRatiosDiffer && !tempRatioExpired

  const originalRatioFormatted = formatBps(
    market.originalReserveRatioBips,
    MARKET_PARAMS_DECIMALS.reserveRatioBips,
  )
  const currentRatioFormatted = formatBps(
    market.reserveRatioBips,
    MARKET_PARAMS_DECIMALS.reserveRatioBips,
  )
  const tempReserveRatioExpiry = hasTempReserveRatio
    ? dayjs
        .unix(market.temporaryReserveRatioExpiry)
        .utc()
        .format("D MMM YYYY, HH:mm [UTC]")
    : undefined

  const pendingPeriodicAprChange = getPendingPeriodicAprChange(market, nowSec)
  const { data: pendingAprSettlementQuote } = usePeriodicAprSettlementQuote(
    marketAccount,
    pendingPeriodicAprChange?.proposedAprBips,
    !!pendingPeriodicAprChange?.isResponseWindowElapsed,
  )
  const aprChangeError = getAprChangeError(market)
  const pendingAprNeedsSettlement =
    !aprChangeError &&
    pendingAprSettlementQuote?.status ===
      PeriodicAprSettlementStatus.NeedsSettlement
  const pendingAprExecutionErrorStatus =
    pendingAprSettlementQuote &&
    pendingAprSettlementQuote.status !== PeriodicAprSettlementStatus.Ready &&
    pendingAprSettlementQuote.status !==
      PeriodicAprSettlementStatus.NeedsSettlement
      ? pendingAprSettlementQuote.status
      : undefined
  const pendingAprExecutionError =
    aprChangeError ??
    (pendingAprExecutionErrorStatus ===
    PeriodicAprSettlementStatus.ExecutionNotEnabled
      ? t("marketParameters.pendingPeriodicApr.executionNotEnabled")
      : pendingAprExecutionErrorStatus)
  const aprDisplay = getMarketAprDisplayBips(market)
  const aprCopy = getMarketAprCopy(market)
  const currentAprFormatted = formatBps(
    aprDisplay.configuredAprBips,
    MARKET_PARAMS_DECIMALS.annualInterestBips,
  )
  const pendingAprFormatted = pendingPeriodicAprChange
    ? formatBps(
        pendingPeriodicAprChange.proposedAprBips,
        MARKET_PARAMS_DECIMALS.annualInterestBips,
      )
    : undefined
  const pendingAprReadyAt = pendingPeriodicAprChange
    ? dayjs
        .unix(pendingPeriodicAprChange.responseWindowEnd)
        .utc()
        .format("D MMM YYYY, HH:mm [UTC]")
    : undefined
  const canExecutePendingApr =
    !aprChangeError &&
    !!pendingPeriodicAprChange?.isResponseWindowElapsed &&
    pendingAprSettlementQuote?.status === PeriodicAprSettlementStatus.Ready
  const pendingAprNoticeKey = (() => {
    if (!pendingPeriodicAprChange) return undefined
    if (!pendingPeriodicAprChange.isResponseWindowElapsed) {
      return "marketParameters.pendingPeriodicApr.pendingNotice"
    }
    if (pendingAprNeedsSettlement) {
      if (pendingAprSettlementQuote?.needsRepayment) {
        return "marketParameters.pendingPeriodicApr.settlementNotice"
      }
      return (pendingAprSettlementQuote?.remainingBatchesAfterThisPass ?? 0) > 0
        ? "marketParameters.pendingPeriodicApr.settlementNoticeMultiPass"
        : "marketParameters.pendingPeriodicApr.settlementNoticeZero"
    }
    if (pendingAprExecutionError) {
      return "marketParameters.pendingPeriodicApr.blockedNotice"
    }
    return "marketParameters.pendingPeriodicApr.readyNotice"
  })()
  const pendingAprNotice =
    pendingAprNoticeKey && pendingAprFormatted
      ? t(pendingAprNoticeKey, {
          currentApr: currentAprFormatted,
          proposedApr: pendingAprFormatted,
          readyAt: pendingAprReadyAt,
          reason: pendingAprExecutionError,
          amount: pendingAprSettlementQuote
            ? formatTokenWithCommas(pendingAprSettlementQuote.amountToSettle)
            : undefined,
          symbol: market.underlyingToken.symbol,
          totalBatches: pendingAprSettlementQuote?.unpaidBatchCount,
          perPass: pendingAprSettlementQuote?.maxBatches,
        })
      : undefined
  const aprNoticeDismissKey =
    pendingPeriodicAprChange && pendingAprNoticeKey
      ? `${pendingPeriodicAprChange.proposalTimestamp}:${pendingAprNoticeKey}`
      : null
  // After applying (directly or via settlement) the proposal disappears from
  // `getPendingPeriodicAprChange`; confirm the outcome instead of leaving a
  // gap where the banner silently vanished.
  const showAppliedAprNotice =
    holdTheMarket &&
    !pendingPeriodicAprChange &&
    isAprSettlementSuccess &&
    !isAppliedNoticeDismissed

  const handleClickWithdrawals = () => {
    dispatch(setCheckBlock(4))
    dispatch(
      setSidebarHighlightState({
        borrowRepay: false,
        statusDetails: false,
        marketSummary: false,
        withdrawals: true,
        lenders: false,
        mla: false,
        marketHistory: false,
      }),
    )
  }

  const handleExecutePendingAprChange = () => {
    if (!pendingPeriodicAprChange || !pendingAprSettlementQuote) return

    settleAndApplyPendingApr({
      proposedAprBips: pendingPeriodicAprChange.proposedAprBips,
      quote: pendingAprSettlementQuote,
    })
  }

  const handleSettleAndApplyPendingApr = () => {
    if (!pendingPeriodicAprChange || !pendingAprSettlementQuote) return

    settleAndApplyPendingApr({
      proposedAprBips: pendingPeriodicAprChange.proposedAprBips,
      quote: pendingAprSettlementQuote,
    })
  }

  const periodicTiming = getPeriodicWindowTiming(market, nowSec)
  const showPeriodicBorrowerPanel =
    Boolean(market.periodicHooksConfig) &&
    Boolean(periodicTiming) &&
    !periodicTiming?.isTermClosed &&
    !market.isClosed

  const zeroAmount = market.underlyingToken.getAmount(0)
  const gracePeriodLabel = humanizeDuration(
    (market.delinquencyGracePeriod ?? 0) * 1000,
    { largest: 1, round: true },
  )

  let periodicRepayRows: TransactionBlockRow[] | undefined
  let periodicRepayFooter: React.ReactNode
  if (showPeriodicBorrowerPanel && periodicTiming) {
    if (periodicTiming.isOpen) {
      const activeBatch = withdrawals?.activeWithdrawal
      const requestedInWindow = activeBatch?.normalizedTotalAmount ?? zeroAmount
      const activeRequests = activeBatch?.requests ?? []
      const activeLenderCount = new Set(
        activeRequests.map((req) => req.address.toLowerCase()),
      ).size
      const reserves = market.totalAssets ?? zeroAmount
      const keepReady = requestedInWindow.gt(reserves)
        ? requestedInWindow.sub(reserves)
        : zeroAmount

      periodicRepayRows = [
        {
          label: t("marketDetails.borrower.periodicWindow.requestedInWindow"),
          value: formatTokenWithCommas(requestedInWindow, { withSymbol: true }),
          subvalue:
            activeLenderCount > 0
              ? t("marketDetails.borrower.periodicWindow.lendersCount", {
                  count: activeLenderCount,
                })
              : undefined,
        },
        {
          label: t("marketDetails.borrower.periodicWindow.newRequests"),
          value: String(activeRequests.length),
        },
      ]

      periodicRepayFooter = (
        <Tooltip
          arrow
          placement="right"
          title={t("marketDetails.borrower.periodicWindow.keepReadyTooltip", {
            gracePeriod: gracePeriodLabel,
          })}
        >
          <Box
            sx={{
              width: "100%",
              boxSizing: "border-box",
              backgroundColor: COLORS.whiteSmoke,
              borderRadius: "10px",
              padding: "10px 12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              cursor: "default",
            }}
          >
            <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <Typography
                sx={{
                  fontSize: "13px",
                  lineHeight: "18px",
                  fontWeight: 500,
                  color: COLORS.blackRock,
                }}
              >
                {periodicTiming.currentWindowEnd !== undefined
                  ? t("marketDetails.borrower.periodicWindow.keepReadyBy", {
                      date: formatShortPeriodicWindowDateUtc(
                        periodicTiming.currentWindowEnd,
                      ),
                    })
                  : t("marketDetails.borrower.periodicWindow.keepReady")}
              </Typography>
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: COLORS.manate,
                }}
              >
                {t(
                  "marketDetails.borrower.periodicWindow.requestedMinusReserves",
                )}
              </Typography>
            </Box>
            <Typography
              sx={{
                fontSize: "13px",
                lineHeight: "20px",
                fontWeight: 600,
                color: COLORS.blackRock,
                whiteSpace: "nowrap",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {formatTokenWithCommas(keepReady, { withSymbol: true })}
            </Typography>
          </Box>
        </Tooltip>
      )
    } else {
      const expiredBatches = withdrawals?.expiredPendingWithdrawals ?? []
      const requestedLast = expiredBatches.reduce(
        (acc, batch) => acc.add(batch.normalizedTotalAmount),
        zeroAmount,
      )
      const paidOutLast = expiredBatches.reduce(
        (acc, batch) => acc.add(batch.normalizedAmountPaid),
        zeroAmount,
      )
      const stillOwed = withdrawals?.expiredWithdrawalsTotalOwed ?? zeroAmount
      const lastLenderCount = new Set(
        expiredBatches.flatMap((batch) =>
          (batch.requests ?? []).map((req) => req.address.toLowerCase()),
        ),
      ).size

      periodicRepayRows = [
        {
          label: t(
            "marketDetails.borrower.periodicWindow.requestedInLastWindow",
          ),
          value: formatTokenWithCommas(requestedLast, { withSymbol: true }),
          subvalue:
            lastLenderCount > 0
              ? t("marketDetails.borrower.periodicWindow.lendersCount", {
                  count: lastLenderCount,
                })
              : undefined,
        },
        {
          label: t("marketDetails.borrower.periodicWindow.paidOut"),
          value: formatTokenWithCommas(paidOutLast, { withSymbol: true }),
        },
      ]

      periodicRepayFooter = stillOwed.gt(0) ? (
        <Box sx={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <Box
            sx={{
              width: "100%",
              boxSizing: "border-box",
              backgroundColor: "rgba(251, 237, 195, 0.55)",
              border: `1px solid ${COLORS.oasis}`,
              borderRadius: "10px",
              padding: "10px 12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <Typography
                sx={{
                  fontSize: "13px",
                  lineHeight: "18px",
                  fontWeight: 500,
                  color: COLORS.amberText,
                }}
              >
                {t("marketDetails.borrower.periodicWindow.stillOwed")}
              </Typography>
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: COLORS.butteredRum,
                }}
              >
                {t("marketDetails.borrower.periodicWindow.inWithdrawalQueue")}
              </Typography>
            </Box>
            <Typography
              sx={{
                fontSize: "13px",
                lineHeight: "20px",
                fontWeight: 600,
                color: COLORS.amberText,
                whiteSpace: "nowrap",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {formatTokenWithCommas(stillOwed, { withSymbol: true })}
            </Typography>
          </Box>

          <Typography
            sx={{
              fontSize: "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.manate,
            }}
          >
            {t("marketDetails.borrower.periodicWindow.repayQueueHint", {
              amount: formatTokenWithCommas(stillOwed, { withSymbol: true }),
              gracePeriod: gracePeriodLabel,
            })}
          </Typography>
        </Box>
      ) : undefined
    }
  }

  return (
    <>
      {holdTheMarket && (
        <Box sx={MarketTxUpperButtonsContainer}>
          {/* <Button variant="outlined" color="secondary" size="small"> */}
          {/*  {t("marketDetails.borrower.buttons.kyc")} */}
          {/* </Button> */}
          {/* <Button variant="outlined" color="secondary" size="small"> */}
          {/*  {t("marketDetails.borrower.buttons.mla")} */}
          {/* </Button> */}
          <CapacityModal marketAccount={marketAccount} />
          <AprModal marketAccount={marketAccount} />
          {market.isClosed && market.repaymentDate !== undefined && (
            <RecoverUnderlyingModal marketAccount={marketAccount} />
          )}
          {allowSetMinDeposit && (
            <MinimumDepositModal marketAccount={marketAccount} />
          )}
          {isFixedTerm && isAllowTermReduction && (
            <MaturityModal marketAccount={marketAccount} />
          )}
          <MarketTelegramButton />
          <MarketMoreMenu market={market} />
        </Box>
      )}

      {holdTheMarket && <Divider sx={{ margin: "32px 0" }} />}

      {isMarketDefaulted && <MarketDefaultNotice variant="ownMarket" />}

      {!isMarketDefaulted && otherDefaultedAddresses.length > 0 && (
        <MarketDefaultNotice
          variant="otherMarket"
          count={otherDefaultedAddresses.length}
          markets={otherDefaultedMarkets}
        />
      )}

      {tempRatioExpired && (
        <Box
          sx={{
            display: "flex",
            gap: "10px",
            padding: "12px 16px",
            borderRadius: "8px",
            backgroundColor: COLORS.oasis,
            border: `1px solid ${COLORS.galliano}`,
            mb: "24px",
          }}
        >
          <Typography variant="text3" sx={{ color: COLORS.butteredRum }}>
            {t("marketParameters.tempReserveRatio.borrowerExpiredNotice", {
              currentRatio: currentRatioFormatted,
              originalRatio: originalRatioFormatted,
            })}{" "}
            <Link
              href={EXTERNAL_LINKS.DOCS_REDUCING_APR}
              target="_blank"
              style={{ color: COLORS.butteredRum, fontWeight: 600 }}
            >
              {t("common.buttons.learnMore")}
            </Link>
          </Typography>
        </Box>
      )}

      {hasTempReserveRatio && (
        <Box
          sx={{
            display: "flex",
            gap: "10px",
            padding: "12px 16px",
            borderRadius: "8px",
            backgroundColor: COLORS.whiteSmoke,
            border: `1px solid ${COLORS.iron}`,
            mb: "24px",
          }}
        >
          <Typography variant="text3" sx={{ color: COLORS.blackRock }}>
            {t("marketParameters.tempReserveRatio.borrowerActiveNotice", {
              currentRatio: currentRatioFormatted,
              originalRatio: originalRatioFormatted,
              expiry: tempReserveRatioExpiry,
            })}{" "}
            <Link
              href={EXTERNAL_LINKS.DOCS_REDUCING_APR}
              target="_blank"
              style={{ color: COLORS.blackRock, fontWeight: 600 }}
            >
              {t("common.buttons.learnMore")}
            </Link>
          </Typography>
        </Box>
      )}

      {holdTheMarket &&
        pendingPeriodicAprChange &&
        pendingAprNotice &&
        dismissedAprNoticeKey !== aprNoticeDismissKey && (
          <PeriodicNoticeBanner
            tone="info"
            title={t(aprCopy.pendingAprBannerTitleKey, {
              currentApr: currentAprFormatted,
              proposedApr: pendingAprFormatted,
            })}
            body={pendingAprNotice}
            onClose={() => setDismissedAprNoticeKey(aprNoticeDismissKey)}
            sx={{ mb: "24px" }}
            action={
              pendingPeriodicAprChange.isResponseWindowElapsed &&
              (pendingAprNeedsSettlement ? (
                <Button
                  variant="outlined"
                  color="secondary"
                  size="small"
                  disabled={isPendingAprSettlement}
                  onClick={handleSettleAndApplyPendingApr}
                >
                  {(() => {
                    if (isPendingAprSettlement) {
                      return t("marketParameters.pendingPeriodicApr.settling")
                    }
                    if (
                      (pendingAprSettlementQuote?.remainingBatchesAfterThisPass ??
                        0) > 0
                    ) {
                      return t(
                        "marketParameters.pendingPeriodicApr.processBatchesProgress",
                        {
                          perPass: pendingAprSettlementQuote?.maxBatches,
                          total: pendingAprSettlementQuote?.unpaidBatchCount,
                        },
                      )
                    }
                    return pendingAprSettlementQuote?.needsRepayment
                      ? t("marketParameters.pendingPeriodicApr.settleAndApply")
                      : t("marketParameters.pendingPeriodicApr.processBatches")
                  })()}
                </Button>
              ) : (
                <Button
                  variant="outlined"
                  color="secondary"
                  size="small"
                  disabled={!canExecutePendingApr || isPendingAprSettlement}
                  onClick={handleExecutePendingAprChange}
                >
                  {isPendingAprSettlement
                    ? t("marketParameters.pendingPeriodicApr.executing")
                    : t("marketParameters.pendingPeriodicApr.execute")}
                </Button>
              ))
            }
          />
        )}

      {showAppliedAprNotice && (
        <PeriodicNoticeBanner
          tone="success"
          title={t(aprCopy.appliedAprNoticeTitleKey)}
          body={t(aprCopy.appliedAprNoticeBodyKey, {
            currentApr: currentAprFormatted,
          })}
          onClose={() => setIsAppliedNoticeDismissed(true)}
          sx={{ mb: "24px" }}
        />
      )}

      <Box sx={MarketTxContainer}>
        <TransactionBlock
          title={t("marketDetails.borrower.transactions.toRepay.title")}
          tooltip={t("marketDetails.borrower.transactions.toRepay.tooltip")}
          amount={
            isTooSmallOutstandingDebt
              ? "< 0.00001"
              : formatTokenWithCommas(market.outstandingDebt)
          }
          asset={market.underlyingToken.symbol}
          warning={market.isIncurringPenalties || market.isDelinquent}
          extraContent={
            showPeriodicBorrowerPanel ? (
              <PeriodicWithdrawalWindowBanner
                market={market}
                openSubtitleMode="closesAt"
              />
            ) : undefined
          }
          rows={periodicRepayRows}
          footerContent={periodicRepayFooter}
        >
          {!disableRepay && (
            <RepayModal
              marketAccount={marketAccount}
              disableRepayBtn={disableRepay}
            />
          )}
        </TransactionBlock>

        <TransactionBlock
          title={t("common.fields.availableToBorrow")}
          tooltip={t("marketDetails.borrower.transactions.toBorrow.tooltip")}
          amount={formatTokenWithCommas(marketAccount.market.borrowableAssets)}
          asset={market.underlyingToken.symbol}
        >
          {!hideBorrow && (
            <BorrowModal
              market={market}
              marketAccount={marketAccount}
              disableBorrowBtn={disableBorrow}
            />
          )}
        </TransactionBlock>
      </Box>

      {!isOngoingWDsZero && (
        <>
          <Divider sx={{ margin: "32px 0 40px" }} />

          <Box sx={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            <Typography variant="title3">
              {t("marketDetails.borrower.transactions.ongoingWDs.title", {
                count: ongoingWDs,
              })}
            </Typography>

            <Button
              variant="contained"
              color="secondary"
              size="small"
              sx={{ width: "fit-content" }}
              onClick={handleClickWithdrawals}
            >
              {t("common.buttons.goToWithdrawals")}
            </Button>
          </Box>
        </>
      )}
    </>
  )
}

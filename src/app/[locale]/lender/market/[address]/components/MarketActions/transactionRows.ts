import { MarketAccount } from "@wildcatfi/wildcat-sdk"
import humanizeDuration from "humanize-duration"

import { TransactionBlockRow } from "@/components/TransactionBlock/interface"
import { formatBps, formatTokenWithCommas } from "@/utils/formatters"
import {
  isRevolvingAprMarket,
  projectRevolvingLenderAprBips,
} from "@/utils/marketApr"
import { formatCompactDuration } from "@/utils/periodicWithdrawalWindow"

type MarketActionRowLabels = {
  walletBalance: string
  minimumDeposit: string
  withdrawalCycle: string
  gracePeriod: string
  schedule?: string
  formatScheduleValue?: (window: string, period: string) => string
  formatAprAfterDepositLabel?: (amount: string, symbol: string) => string
}

export const getMarketActionRows = (
  marketAccount: MarketAccount,
  labels: MarketActionRowLabels,
): {
  depositRows: TransactionBlockRow[]
  withdrawRows: TransactionBlockRow[]
} => {
  const { market, underlyingBalance } = marketAccount
  const {
    underlyingToken: { symbol },
    hooksConfig,
    withdrawalBatchDuration,
    delinquencyGracePeriod,
    periodicHooksConfig,
  } = market
  const { minimumDeposit } = hooksConfig ?? {}
  const formatDuration = (seconds: number) =>
    humanizeDuration(seconds * 1000, { largest: 1, round: true })

  let aprAfterDepositRow: TransactionBlockRow | undefined
  if (isRevolvingAprMarket(market) && labels.formatAprAfterDepositLabel) {
    let sampleAmount
    if (minimumDeposit && minimumDeposit.gt(0)) {
      sampleAmount = minimumDeposit
    } else if (marketAccount.maximumDeposit.gt(0)) {
      sampleAmount = marketAccount.maximumDeposit
    }
    if (sampleAmount && sampleAmount.gt(0)) {
      const projected = projectRevolvingLenderAprBips(market, {
        depositAmount: sampleAmount,
      })
      if (projected) {
        aprAfterDepositRow = {
          label: labels.formatAprAfterDepositLabel(
            formatTokenWithCommas(sampleAmount),
            symbol,
          ),
          value: `${formatBps(projected.currentAprBips)}% → ${formatBps(
            projected.projectedAprBips,
          )}%`,
        }
      }
    }
  }

  const isPeriodic = Boolean(periodicHooksConfig?.periodDuration)
  const scheduleRow: TransactionBlockRow =
    isPeriodic &&
    periodicHooksConfig &&
    labels.schedule &&
    labels.formatScheduleValue
      ? {
          label: labels.schedule,
          value: labels.formatScheduleValue(
            formatCompactDuration(
              periodicHooksConfig.withdrawalWindowDuration,
              1,
            ),
            formatDuration(periodicHooksConfig.periodDuration),
          ),
        }
      : {
          label: labels.withdrawalCycle,
          value: formatDuration(withdrawalBatchDuration),
        }

  return {
    depositRows: [
      {
        label: labels.walletBalance,
        value: `${formatTokenWithCommas(underlyingBalance)} ${symbol}`,
      },
      ...(minimumDeposit
        ? [
            {
              label: labels.minimumDeposit,
              value: `${formatTokenWithCommas(minimumDeposit)} ${symbol}`,
            },
          ]
        : []),
      ...(aprAfterDepositRow ? [aprAfterDepositRow] : []),
    ],
    withdrawRows: [
      scheduleRow,
      {
        label: labels.gracePeriod,
        value: formatDuration(delinquencyGracePeriod),
      },
    ],
  }
}

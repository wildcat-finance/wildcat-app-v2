import { HooksKind } from "@wildcatfi/wildcat-sdk"

import { formatCompactDuration } from "@/utils/periodicWithdrawalWindow"

const formatFixedTermDate = (millisecondsFromNow: number) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(Date.now() + millisecondsFromNow)

export const getMobileMarketTermLabel = (marketItem: {
  term: { kind: HooksKind; fixedPeriod?: number | null }
  periodicSchedule?: {
    withdrawalWindowDuration: number
    periodDuration: number
  }
}) => {
  if (marketItem.term.kind === HooksKind.PeriodicTerm) {
    if (marketItem.periodicSchedule) {
      return `Periodic term · ${formatCompactDuration(
        marketItem.periodicSchedule.withdrawalWindowDuration,
        1,
      )} every ${formatCompactDuration(
        marketItem.periodicSchedule.periodDuration,
        1,
      )} withdrawal`
    }
    return "Periodic Term"
  }
  if (marketItem.term.kind === HooksKind.FixedTerm) {
    return `Fixed Term: ${formatFixedTermDate(
      marketItem.term.fixedPeriod ?? 0,
    )}`
  }
  return "Open Term"
}

import { HooksKind } from "@wildcatfi/wildcat-sdk"

const formatFixedTermDate = (millisecondsFromNow: number) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(Date.now() + millisecondsFromNow)

export const getMobileMarketTermLabel = (marketItem: {
  term: { kind: HooksKind; fixedPeriod?: number | null }
}) => {
  if (marketItem.term.kind === HooksKind.PeriodicTerm) return "Periodic Term"
  if (marketItem.term.kind === HooksKind.FixedTerm) {
    return `Fixed Term: ${formatFixedTermDate(
      marketItem.term.fixedPeriod ?? 0,
    )}`
  }
  return "Open Term"
}

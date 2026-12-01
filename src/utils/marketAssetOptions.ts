import { MarketAccount } from "@wildcatfi/wildcat-sdk"

import { MarketsFilterSelectItem } from "@/components/MarketsFilterSelect/interface"

/**
 * Asset filter options: the underlying assets the markets lend, one per symbol
 * because the filters match markets by underlying symbol. Market tokens and
 * wrapper shares never match a market, so they are not offered.
 */
export const getMarketAssetOptions = (
  marketAccounts: MarketAccount[],
): MarketsFilterSelectItem[] => {
  const options = new Map<string, MarketsFilterSelectItem>()
  marketAccounts.forEach(({ market: { underlyingToken } }) => {
    if (options.has(underlyingToken.symbol)) return
    options.set(underlyingToken.symbol, {
      id: underlyingToken.address,
      name: underlyingToken.symbol,
    })
  })
  return Array.from(options.values())
}

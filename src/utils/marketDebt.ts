import { Market, TokenAmount } from "@wildcatfi/wildcat-sdk"

export type MarketTotalDebtFields = Pick<
  Market,
  "totalSupply" | "underlyingToken"
>

export const getMarketTotalDebt = (
  market: MarketTotalDebtFields,
): TokenAmount => market.underlyingToken.getAmount(market.totalSupply.raw)

export const getMarketTotalDebtUsd = (
  market: MarketTotalDebtFields,
  usdPrices: Record<string, number> | undefined,
): number | undefined => {
  const price = usdPrices?.[market.underlyingToken.address.toLowerCase()]
  if (price === undefined) return undefined
  const debt = getMarketTotalDebt(market)
  return parseFloat(debt.format(debt.decimals)) * price
}

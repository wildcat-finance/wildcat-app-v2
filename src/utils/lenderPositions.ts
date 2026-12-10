import { MarketAccount, TokenAmount } from "@wildcatfi/wildcat-sdk"

import type { WrappedPositions } from "@/hooks/wrapper/useLenderWrappedPositions"

/** The lender's direct market tokens plus the value of their wrapper shares. */
export const getLenderLoan = (
  account: MarketAccount,
  wrappedPositions: WrappedPositions | undefined,
): TokenAmount | undefined => {
  const wrapped = wrappedPositions?.[account.market.address.toLowerCase()]
  if (!wrappedPositions || wrapped === null) return undefined
  return wrapped && !wrapped.raw.isZero()
    ? account.marketBalance.add(wrapped)
    : account.marketBalance
}

/** The lender has used the market directly or holds its wrapper shares. */
export const hasLenderPosition = (
  account: MarketAccount,
  wrappedPositions: WrappedPositions | undefined,
): boolean | undefined => {
  if (account.hasEverInteracted) return true
  const wrapped = wrappedPositions?.[account.market.address.toLowerCase()]
  if (!wrappedPositions || wrapped === null) return undefined
  return wrapped?.gt(0) ?? false
}

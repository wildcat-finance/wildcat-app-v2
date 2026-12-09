import { MarketAccount, TokenAmount } from "@wildcatfi/wildcat-sdk"

import type { WrappedPositions } from "@/hooks/wrapper/useLenderWrappedPositions"

/** The lender's direct market tokens plus the value of their wrapper shares. */
export const getLenderLoan = (
  account: MarketAccount,
  wrappedPositions: WrappedPositions,
): TokenAmount => {
  const wrapped = wrappedPositions[account.market.address.toLowerCase()]
  return wrapped ? account.marketBalance.add(wrapped) : account.marketBalance
}

/** The lender has used the market directly or holds its wrapper shares. */
export const hasLenderPosition = (
  account: MarketAccount,
  wrappedPositions: WrappedPositions,
): boolean =>
  account.hasEverInteracted ||
  !!wrappedPositions[account.market.address.toLowerCase()]

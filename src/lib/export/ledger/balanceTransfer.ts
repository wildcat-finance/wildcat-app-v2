import { DecodedMarketEvent, MarketMetadata } from "../types"

const zero = "0x0000000000000000000000000000000000000000"

// A queue emits a Transfer to the market, but its dedicated event accounts
// for the shares. A plain transfer to the same address changes token balances.
export function isBalanceTransfer(
  market: MarketMetadata,
  event: DecodedMarketEvent,
  next?: DecodedMarketEvent,
): event is DecodedMarketEvent & { participant: string; counterparty: string } {
  const { participant, counterparty } = event
  if (
    event.name !== "Transfer" ||
    !participant ||
    !counterparty ||
    participant === counterparty
  )
    return false
  if (market.version !== "2.5")
    return (
      participant !== zero &&
      counterparty !== zero &&
      participant !== market.address &&
      counterparty !== market.address
    )
  if (!next || next.transactionHash !== event.transactionHash) return true
  if (
    participant === zero &&
    next.name === "Deposit" &&
    next.participant === counterparty
  )
    return false
  if (
    counterparty === market.address &&
    next.name === "WithdrawalQueued" &&
    next.participant === participant
  )
    return false
  return !(
    participant === market.address &&
    counterparty === zero &&
    next.name === "WithdrawalBatchPayment"
  )
}

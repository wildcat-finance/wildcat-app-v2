import type { BigNumberish } from "ethers"

import { percentagesFromRateSeconds, RateSeconds } from "./dailyRates"
import { BIPS, RAY, rayMul, SECONDS_PER_YEAR } from "../bigint"
import type {
  DecodedMarketEvent,
  InterestAccrualRow,
  MarketMetadata,
} from "../types"

export type AccountingState = {
  isClosed: boolean
  isDelinquent: boolean
  annualInterestBips: BigNumberish
  protocolFeeBips: BigNumberish
  reserveRatioBips: BigNumberish
  timeDelinquent: BigNumberish
  lastInterestAccruedTimestamp: BigNumberish
  scaledTotalSupply: BigNumberish
  scaledPendingWithdrawals: BigNumberish
  scaleFactor: BigNumberish
  accruedProtocolFees: BigNumberish
  normalizedUnclaimedWithdrawals: BigNumberish
  withdrawalRemainder?: BigNumberish
}

const integer = (value: BigNumberish) => BigInt(String(value))
const linear = (bips: bigint, seconds: number) =>
  (bips * RAY * BigInt(seconds)) / (BIPS * SECONDS_PER_YEAR)
const bipMul = (amount: bigint, bips: bigint) =>
  (amount * bips + BIPS / 2n) / BIPS

export const normalizedWithCarry = (
  scaled: bigint,
  factor: bigint,
  carry = 0n,
) => (scaled * factor + carry + RAY / 2n) / RAY

export const lenderObligation = (state: AccountingState) =>
  normalizedWithCarry(
    integer(state.scaledTotalSupply),
    integer(state.scaleFactor),
    integer(state.withdrawalRemainder ?? 0),
  ) + integer(state.normalizedUnclaimedWithdrawals)

export const intervalFee = (
  scaled: bigint,
  factor: bigint,
  baseRay: bigint,
  feeBips: bigint,
) => rayMul(scaled, rayMul(factor, bipMul(baseRay, feeBips)))

function baseInterest(
  annual: bigint,
  commitment: number | undefined,
  drawn: bigint,
  supply: bigint,
  seconds: number,
) {
  if (commitment === undefined) return linear(annual, seconds)
  if (supply === 0n) return 0n
  const principal = drawn < supply ? drawn : supply
  return (
    linear(BigInt(commitment), seconds) +
    (linear(annual, seconds) * principal) / supply
  )
}

export function closingBaseRateRay(
  market: MarketMetadata,
  state: AccountingState,
  drawn: bigint,
) {
  return state.isClosed
    ? 0n
    : baseInterest(
        integer(state.annualInterestBips),
        market.commitmentFeeBips,
        drawn,
        rayMul(integer(state.scaledTotalSupply), integer(state.scaleFactor)),
        Number(SECONDS_PER_YEAR),
      )
}

export type Growth = { base: bigint; penalty: bigint; protocol: bigint }
export const emptyGrowth = (): Growth => ({
  base: 0n,
  penalty: 0n,
  protocol: 0n,
})

export function addRecordedGrowth(total: Growth, row: InterestAccrualRow) {
  total.base += row.baseInterestRay
  total.penalty += row.delinquencyFeeRay
  total.protocol += row.baseInterestRay * BigInt(row.protocolFeeBips)
}

export type LiquidityChange = {
  timestamp: number
  blockNumber: number
  transactionHash?: string
  delinquent: boolean
  reserve: number
  closed?: boolean
}

// Between writes the market can accrue at repayment, deadline and batch expiry.
// At an expired batch the closing view supplies the resulting share, cash and
// carry balances. The next interval uses that supply for revolving interest.
export function pendingGrowth(
  market: MarketMetadata,
  stored: AccountingState,
  projected: AccountingState,
  timestamp: number,
  expiry: number,
  checkpointAssets: bigint,
  drawn: bigint,
  penaltyBips: number,
  grace: number,
  blockNumber: number,
): Growth & { changes: LiquidityChange[] } {
  const result = { ...emptyGrowth(), changes: [] as LiquidityChange[] }
  let from = Number(stored.lastInterestAccruedTimestamp)
  if (stored.isClosed) return result
  const date = market.repaymentDate ?? 0
  const deadline = market.repaymentDeadline ?? 0
  const boundaries = new Set([timestamp])
  if (date > from && date <= timestamp) boundaries.add(date)
  if (deadline > from && deadline < timestamp) boundaries.add(deadline)
  if (expiry > 0 && expiry >= from && expiry < timestamp) boundaries.add(expiry)
  const annual = integer(stored.annualInterestBips)
  const feeBips = integer(stored.protocolFeeBips)
  let reserve = integer(stored.reserveRatioBips)
  let scaled = integer(stored.scaledTotalSupply)
  let pending = integer(stored.scaledPendingWithdrawals)
  let carry = integer(stored.withdrawalRemainder ?? 0)
  let unclaimed = integer(stored.normalizedUnclaimedWithdrawals)
  let factor = integer(stored.scaleFactor)
  let fees = integer(stored.accruedProtocolFees)
  let delinquent = stored.isDelinquent
  let timer = Number(stored.timeDelinquent)
  const liquidityRequired = () => {
    const pendingValue = normalizedWithCarry(pending, factor, carry)
    const activeValue =
      normalizedWithCarry(scaled, factor, carry) - pendingValue
    return pendingValue + bipMul(activeValue, reserve) + fees + unclaimed
  }
  const closedAtBoundary = () =>
    projected.isClosed &&
    factor === integer(projected.scaleFactor) &&
    checkpointAssets >=
      normalizedWithCarry(scaled, factor, carry) + fees + unclaimed
  const change = (at: number, closed = false) =>
    result.changes.push({
      timestamp: at,
      blockNumber,
      delinquent: closed ? false : delinquent,
      reserve: Number(closed ? BIPS : reserve),
      closed,
    })
  let closed = false
  const ordered = Array.from(boundaries).sort((a, b) => a - b)
  for (let i = 0; i < ordered.length; i += 1) {
    const to = ordered[i]
    const seconds = to - from
    const base = baseInterest(
      annual,
      market.commitmentFeeBips,
      drawn,
      rayMul(scaled, factor),
      seconds,
    )
    let penaltySeconds = Math.min(seconds, Math.max(0, timer - grace))
    if (delinquent) {
      penaltySeconds =
        date > 0 && from >= date
          ? seconds
          : Math.max(0, seconds - Math.max(0, grace - timer))
    }
    const penalty = linear(BigInt(penaltyBips), penaltySeconds)
    timer = delinquent ? timer + seconds : Math.max(0, timer - seconds)
    result.base += base
    result.penalty += penalty
    result.protocol += base * feeBips
    fees += intervalFee(scaled, factor, base, feeBips)
    factor += rayMul(factor, base + penalty)
    if (from < date && to === date) {
      reserve = BIPS
      delinquent = liquidityRequired() > checkpointAssets
      closed = closedAtBoundary()
      change(to, closed)
      if (closed) break
    }
    if (to === expiry && expiry < timestamp) {
      scaled = integer(projected.scaledTotalSupply)
      pending = integer(projected.scaledPendingWithdrawals)
      carry = integer(projected.withdrawalRemainder ?? 0)
      unclaimed = integer(projected.normalizedUnclaimedWithdrawals)
      delinquent = liquidityRequired() > checkpointAssets
      closed = date > 0 && to >= date && closedAtBoundary()
      change(to, closed)
      if (closed) break
    }
    from = to
  }
  if (projected.isClosed && !closed) change(timestamp, true)
  if (
    factor !== integer(projected.scaleFactor) ||
    fees !== integer(projected.accruedProtocolFees)
  ) {
    throw new Error(
      `Accrual preview disagrees with currentState for ${market.address} at ${timestamp}`,
    )
  }
  return result
}

// Round cumulative rate-seconds once at each boundary so adjacent days add up.
export function cumulativeRateSeconds(
  recorded: Growth,
  preview: Growth,
): RateSeconds {
  const seconds = (ray: bigint) =>
    (ray * SECONDS_PER_YEAR * BIPS + RAY / 2n) / RAY
  return {
    baseBipsSeconds: seconds(recorded.base + preview.base),
    penaltyBipsSeconds: seconds(recorded.penalty + preview.penalty),
    protocolBipsSquaredSeconds: seconds(recorded.protocol + preview.protocol),
  }
}

// StateUpdated records the result of a write. Repayment and batch retirement
// can change liquidity earlier within that write, between two accrual events.
export function recordedLiquidityChanges(
  market: MarketMetadata,
  events: DecodedMarketEvent[],
  initialReserve: number,
) {
  const changes: LiquidityChange[] = []
  let scaled = 0n
  let pending = 0n
  let fees = 0n
  let unclaimed = 0n
  let carry = 0n
  let factor = RAY
  let reserve = BigInt(initialReserve)
  let cash = 0n
  let accruedTo = 0
  const batches = new Map<number, { unpaid: bigint; carry: bigint }>()
  const change = (
    event: DecodedMarketEvent,
    timestamp: number,
    delinquent: boolean,
    closed = false,
  ) => {
    changes.push({
      timestamp,
      blockNumber: event.blockNumber,
      transactionHash: event.transactionHash,
      delinquent,
      reserve: Number(reserve),
      closed,
    })
  }
  const needsCash = () => {
    const pendingValue = normalizedWithCarry(pending, factor, carry)
    const live = normalizedWithCarry(scaled, factor, carry) - pendingValue
    return pendingValue + bipMul(live, reserve) + fees + unclaimed > cash
  }
  for (let i = 0; i < events.length; i += 1) {
    const event = events[i]
    const { args, name } = event
    const expiry = Number(args.expiry)
    if (name === "Deposit") scaled += BigInt(String(args.scaledAmount))
    if (name === "ForceBuyBack") scaled -= BigInt(String(args.scaledAmount))
    if (name === "WithdrawalQueued") {
      const batch = batches.get(expiry) ?? { unpaid: 0n, carry: 0n }
      const shares = BigInt(String(args.scaledAmount))
      batch.unpaid += shares
      pending += shares
      batches.set(expiry, batch)
    }
    if (name === "WithdrawalBatchPayment") {
      const batch = batches.get(expiry)!
      const burned = BigInt(String(args.scaledAmountBurned))
      const paid = BigInt(String(args.normalizedAmountPaid))
      scaled -= burned
      pending -= burned
      unclaimed += paid
      batch.unpaid -= burned
      carry -= batch.carry
      batch.carry = (burned * factor + batch.carry) % RAY
      carry += batch.carry
    }
    if (name === "WithdrawalExecuted") unclaimed -= event.amountRaw ?? 0n
    if (name === "FeesCollected") fees -= event.amountRaw ?? 0n
    if (name === "InterestAndFeesAccrued") {
      factor = BigInt(String(args.scaleFactor))
      fees += BigInt(String(args.protocolFees))
      accruedTo = Number(args.toTimestamp)
      if (accruedTo === market.repaymentDate) {
        reserve = BIPS
        change(event, accruedTo, needsCash())
      }
    }
    if (name === "WithdrawalBatchExpired" || name === "WithdrawalBatchClosed") {
      const batch = batches.get(expiry)
      if (batch && batch.unpaid === 0n) {
        carry -= batch.carry
        batches.delete(expiry)
      }
      if (
        name === "WithdrawalBatchExpired" &&
        accruedTo === expiry &&
        expiry < event.timestamp
      )
        change(event, expiry, needsCash())
    }
    if (name === "AnnualInterestAndReserveRatioBipsUpdated")
      reserve = BigInt(String(args.newReserveRatioBips))
    if (name === "ReserveRatioBipsUpdated")
      reserve = BigInt(String(args.reserveRatioBipsUpdated))
    if (name === "MarketClosed") {
      reserve = BIPS
      change(event, Number(args.timestamp), false, true)
    }
    if (name === "StateUpdated") {
      cash = BigInt(event.checkpointAssetsRaw!)
      change(event, event.timestamp, args.isDelinquent === true)
    }
  }
  return changes
}

export function percentagesFromGrowth(growth: Growth, elapsed: number) {
  const factor = SECONDS_PER_YEAR * BIPS
  return percentagesFromRateSeconds(
    {
      baseBipsSeconds: growth.base * factor,
      penaltyBipsSeconds: growth.penalty * factor,
      protocolBipsSquaredSeconds: growth.protocol * factor,
    },
    elapsed,
    RAY,
  )
}

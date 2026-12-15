export type DelinquencyClockState = {
  isClosed: boolean
  isDelinquent: boolean
  annualInterestBips: number
  timeDelinquent: number
  delinquencyGracePeriod: number
  delinquencyFeeBips: number
  lastInterestAccruedTimestamp: number
}

export const getLiveTimeDelinquent = (
  market: DelinquencyClockState,
  nowSec: number = Date.now() / 1000,
): number => {
  if (market.isClosed) return 0
  if (market.delinquencyFeeBips === 0) return market.timeDelinquent

  const elapsed = Math.max(
    0,
    Math.floor(nowSec) - market.lastInterestAccruedTimestamp,
  )

  return market.isDelinquent
    ? market.timeDelinquent + elapsed
    : Math.max(0, market.timeDelinquent - elapsed)
}

export const getLiveGracePeriodState = (
  market: DelinquencyClockState,
  nowSec: number = Date.now() / 1000,
) => {
  const timeDelinquent = getLiveTimeDelinquent(market, nowSec)
  const gracePeriodDelta = timeDelinquent - market.delinquencyGracePeriod
  const isIncurringPenalties =
    market.delinquencyFeeBips > 0 && gracePeriodDelta > 0

  return {
    timeDelinquent,
    isIncurringPenalties,
    effectiveLenderAprBips:
      market.annualInterestBips +
      (isIncurringPenalties ? market.delinquencyFeeBips : 0),
    timerSeconds: isIncurringPenalties
      ? gracePeriodDelta
      : Math.max(0, -gracePeriodDelta),
  }
}

export const hasLiveDelinquencyClock = (
  market: DelinquencyClockState,
  nowSec: number = Date.now() / 1000,
): boolean =>
  !market.isClosed &&
  market.delinquencyFeeBips > 0 &&
  (market.isDelinquent || getLiveTimeDelinquent(market, nowSec) > 0)

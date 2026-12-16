import { getLiveGracePeriodState } from "./delinquencyClock"
import { formatCompactDuration } from "./formatters"

const market = {
  isClosed: false,
  isDelinquent: true,
  annualInterestBips: 1000,
  delinquencyFeeBips: 200,
  delinquencyGracePeriod: 60,
  timeDelinquent: 59,
  lastInterestAccruedTimestamp: 100,
}

it("starts and ends the penalty APR at the same second as the warning", () => {
  const recovering = { ...market, isDelinquent: false, timeDelinquent: 61 }
  const atGrace = { isIncurringPenalties: false, effectiveLenderAprBips: 1000 }
  const pastGrace = { isIncurringPenalties: true, effectiveLenderAprBips: 1200 }

  expect(getLiveGracePeriodState(market, 101)).toMatchObject(atGrace)
  expect(getLiveGracePeriodState(market, 102)).toMatchObject(pastGrace)
  expect(getLiveGracePeriodState(recovering, 100)).toMatchObject(pastGrace)
  expect(getLiveGracePeriodState(recovering, 101)).toMatchObject(atGrace)
})

it("does not report penalties when delinquencyFeeBips is zero", () => {
  const zeroPenalty = { ...market, delinquencyFeeBips: 0, timeDelinquent: 120 }
  expect(getLiveGracePeriodState(zeroPenalty, 100)).toMatchObject({
    isIncurringPenalties: false,
    effectiveLenderAprBips: 1000,
    timerSeconds: 0,
  })
})

it("counts down available grace and shows elapsed time only during penalties", () => {
  expect(getLiveGracePeriodState(market, 100).timerSeconds).toBe(1)
  expect(getLiveGracePeriodState(market, 101).timerSeconds).toBe(0)
  expect(getLiveGracePeriodState(market, 103).timerSeconds).toBe(2)
})

it("shows consecutive seconds on a multi-day countdown", () => {
  expect(formatCompactDuration(90_156)).toBe("1d 1h 2m 36s")
  expect(formatCompactDuration(90_155)).toBe("1d 1h 2m 35s")
})

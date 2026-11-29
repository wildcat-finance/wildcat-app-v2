import { defaultAbiCoder } from "ethers/lib/utils"

import {
  formatDurationFromHoursInput,
  formatDurationFromSeconds,
  getMarketDurationsInSeconds,
} from "./units"

describe("create-market duration display", () => {
  it("preserves every on-chain duration component", () => {
    expect(formatDurationFromSeconds(Math.round(1.99 * 86_400))).toBe(
      "1 day, 23 hours, 45 minutes, 36 seconds",
    )
    expect(formatDurationFromHoursInput(23.99)).toBe(
      "23 hours, 59 minutes, 24 seconds",
    )
  })

  it("keeps exact short durations concise", () => {
    expect(formatDurationFromHoursInput(0.1)).toBe("6 minutes")
    expect(formatDurationFromSeconds(60)).toBe("1 minute")
  })

  it("does not invent a duration for invalid input", () => {
    expect(formatDurationFromSeconds(Number.NaN)).toBe("")
    expect(formatDurationFromHoursInput(Number.NaN)).toBe("")
  })
})

it("encodes the fractional-hour durations shown on the confirmation screen", () => {
  const formValues = {
    delinquencyGracePeriod: 24.01,
    withdrawalBatchDuration: 1.11,
  }
  const { delinquencyGracePeriod, withdrawalBatchDuration } =
    getMarketDurationsInSeconds(formValues)

  const types = ["uint32", "uint32"]
  const encoded = defaultAbiCoder.encode(types, [
    delinquencyGracePeriod,
    withdrawalBatchDuration,
  ])
  expect(defaultAbiCoder.decode(types, encoded)).toEqual([86_436, 3_996])
  expect(formatDurationFromHoursInput(formValues.delinquencyGracePeriod)).toBe(
    "1 day, 36 seconds",
  )
  expect(formatDurationFromHoursInput(formValues.withdrawalBatchDuration)).toBe(
    "1 hour, 6 minutes, 36 seconds",
  )
})

import { defaultAbiCoder } from "ethers/lib/utils"

import {
  formatDurationFromHoursInput,
  getMarketDurationsInSeconds,
} from "./units"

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

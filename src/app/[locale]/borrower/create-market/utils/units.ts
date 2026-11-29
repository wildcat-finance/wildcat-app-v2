import humanizeDuration from "humanize-duration"

import type { MarketValidationSchemaType } from "../validation/validationSchema"

const SECONDS_PER_HOUR = 3_600

const hoursInputToSeconds = (value: number) =>
  Math.round(Number(value) * SECONDS_PER_HOUR)

export const getMarketDurationsInSeconds = ({
  delinquencyGracePeriod,
  withdrawalBatchDuration,
}: Pick<
  MarketValidationSchemaType,
  "delinquencyGracePeriod" | "withdrawalBatchDuration"
>) => ({
  delinquencyGracePeriod: hoursInputToSeconds(delinquencyGracePeriod),
  withdrawalBatchDuration: hoursInputToSeconds(withdrawalBatchDuration),
})

const formatDurationFromSeconds = (seconds: number) =>
  Number.isFinite(seconds)
    ? humanizeDuration(seconds * 1000, {
        round: true,
        largest: 4,
        units: ["d", "h", "m", "s"],
      })
    : ""

export const formatDurationFromHoursInput = (hours: number) =>
  Number.isFinite(Number(hours))
    ? formatDurationFromSeconds(hoursInputToSeconds(hours))
    : ""

import {
  formatExactWindowTooltipLines,
  formatWindowCountdown,
} from "./periodicWithdrawalWindow"

describe("formatWindowCountdown", () => {
  it("formats sub-minute durations as < 1m", () => {
    expect(formatWindowCountdown(0)).toBe("< 1m")
    expect(formatWindowCountdown(1)).toBe("< 1m")
    expect(formatWindowCountdown(59)).toBe("< 1m")
  })

  it("formats minutes, hours, days, weeks, and months with two largest units and no fractional decimals", () => {
    expect(formatWindowCountdown(179)).toBe("2m")
    expect(formatWindowCountdown(42 * 60)).toBe("42m")
    expect(formatWindowCountdown(18 * 3600 + 42 * 60 + 37)).toBe("18h 42m")
    expect(formatWindowCountdown(5 * 86400 + 3 * 3600 + 15)).toBe("5d 3h")
    expect(formatWindowCountdown(3 * 7 * 86400 + 2 * 86400 + 99)).toBe("3w 2d")
  })
})

describe("formatExactWindowTooltipLines", () => {
  it("formats exact UTC date and local time offset", () => {
    const { utcLine, localLine } = formatExactWindowTooltipLines(
      1796292000, // Thu, 3 Dec 2026 10:00:00 UTC
      "Closes",
    )
    expect(utcLine).toBe("Closes Thu, 3 Dec 2026, 10:00 UTC")
    expect(localLine).toMatch(
      /^Your time: \d{2}:\d{2} \(UTC[+-]\d+(?::\d{2})?\)$/,
    )
  })
})

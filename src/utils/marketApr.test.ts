import { Market, MarketVersion, Token } from "@wildcatfi/wildcat-sdk"
import { providers } from "ethers"

import { projectRevolvingLenderAprBips } from "./marketApr"

const token = new Token(
  1,
  "0x0000000000000000000000000000000000000001",
  "USD Coin",
  "USDC",
  6,
  false,
  new providers.JsonRpcProvider(),
)

const makeRevolvingMarket = () =>
  ({
    version: MarketVersion.V2,
    marketKind: "revolving",
    isClosed: false,
    isIncurringPenalties: false,
    delinquencyFeeBips: 0,
    totalSupply: token.parseAmount("1000"),
    totalAssets: token.parseAmount("560"), // 440 drawn -> 44% utilization
    currentAprDisplayBips: {
      isRevolving: true,
      configuredAprKind: "utilization",
      configuredAprBips: 1500, // 15% draw APR
      commitmentAprBips: 500, // 5% commitment APR
      utilizationBips: 4400,
      currentProtocolAprBips: 0,
      currentEffectiveLenderAprBips: 1160, // 5% + 0.44 * 15% = 11.60%
    },
  }) as unknown as Market

describe("projectRevolvingLenderAprBips", () => {
  it("lowers lender APR when a new deposit dilutes utilization", () => {
    const result = projectRevolvingLenderAprBips(makeRevolvingMarket(), {
      depositAmount: token.parseAmount("100"),
    })
    // 440 / 1100 = 40% -> 500 + 0.40 * 1500 = 1100 bps (11.00%)
    expect(result).toEqual({
      currentAprBips: 1160,
      projectedAprBips: 1100,
    })
  })

  it("raises lender APR when the borrower draws more capital", () => {
    const result = projectRevolvingLenderAprBips(makeRevolvingMarket(), {
      borrowAmount: token.parseAmount("60"),
    })
    // 500 / 1000 = 50% -> 500 + 0.50 * 1500 = 1250 bps (12.50%)
    expect(result).toEqual({
      currentAprBips: 1160,
      projectedAprBips: 1250,
    })
  })

  it("returns undefined for non-revolving markets", () => {
    const standard = makeRevolvingMarket()
    standard.marketKind = "standard"
    Object.assign(standard.currentAprDisplayBips!, {
      isRevolving: false,
      configuredAprKind: "annualInterest",
    })
    expect(
      projectRevolvingLenderAprBips(standard, {
        depositAmount: token.parseAmount("10"),
      }),
    ).toBeUndefined()
  })
})

import {
  MarketAccount,
  MarketOnboardingMode,
  MarketVersion,
} from "@wildcatfi/wildcat-sdk"

import { getAllMarketsAmounts } from "./allMarketsAmounts"

const makeAccount = (address: string, isClosed = false) =>
  ({
    market: {
      address,
      version: MarketVersion.V2,
      isClosed,
    },
  }) as unknown as MarketAccount

describe("getAllMarketsAmounts", () => {
  it("counts verified-only managed markets under selfOnboard instead of manual", () => {
    const selfAddr = "0x0000000000000000000000000000000000000001"
    const verifiedAddr = "0x0000000000000000000000000000000000000002"
    const manualAddr = "0x0000000000000000000000000000000000000003"
    const closedAddr = "0x0000000000000000000000000000000000000004"
    const defaultedAddr = "0x0000000000000000000000000000000000000005"

    const accounts = [
      makeAccount(selfAddr),
      makeAccount(verifiedAddr),
      makeAccount(manualAddr),
      makeAccount(closedAddr, true),
      makeAccount(defaultedAddr),
    ]

    const onboardingByMarket = {
      [selfAddr]: MarketOnboardingMode.Self,
      [verifiedAddr]: MarketOnboardingMode.Managed,
      [manualAddr]: MarketOnboardingMode.Managed,
      [closedAddr]: MarketOnboardingMode.Managed,
      [defaultedAddr]: MarketOnboardingMode.Managed,
    }

    const amounts = getAllMarketsAmounts(
      accounts,
      onboardingByMarket,
      (address) => address === defaultedAddr,
      (market) => market.address === verifiedAddr,
    )

    expect(amounts).toEqual({
      selfOnboard: 2,
      manual: 1,
      terminatedOther: 1,
      defaultedOther: 1,
    })
  })
})

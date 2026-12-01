import { MarketAccount } from "@wildcatfi/wildcat-sdk"

import { getMarketAssetOptions } from "./marketAssetOptions"

const account = (address: string, symbol: string) =>
  ({
    market: { underlyingToken: { address, symbol } },
  }) as unknown as MarketAccount

describe("getMarketAssetOptions", () => {
  it("offers each market's underlying asset once, in market order", () => {
    expect(
      getMarketAssetOptions([
        account("0x01", "USDC"),
        account("0x02", "WBTC"),
        account("0x01", "USDC"),
      ]),
    ).toEqual([
      { id: "0x01", name: "USDC" },
      { id: "0x02", name: "WBTC" },
    ])
  })

  it("keeps one option per symbol, since the filter matches by symbol", () => {
    expect(
      getMarketAssetOptions([account("0x01", "DAI"), account("0x02", "DAI")]),
    ).toEqual([{ id: "0x01", name: "DAI" }])
  })

  it("offers nothing when there are no markets", () => {
    expect(getMarketAssetOptions([])).toEqual([])
  })
})

/* eslint-disable import/no-extraneous-dependencies */
import { renderHook } from "@testing-library/react"
import {
  MarketAccount,
  Signer,
  SupportedChainId,
  Token,
} from "@wildcatfi/wildcat-sdk"

import { useLenderWrappedPositions } from "@/hooks/wrapper/useLenderWrappedPositions"

import { useGenerateCapacityBarData } from "./useGenerateCapacityBarData"

jest.mock("wagmi", () => ({
  useAccount: () => ({ address: "0x0000000000000000000000000000000000000011" }),
}))
jest.mock("@/hooks/wrapper/useLenderWrappedPositions", () => ({
  useLenderWrappedPositions: jest.fn(),
}))

const MARKET = "0x00000000000000000000000000000000000000Aa"

const token = new Token(
  SupportedChainId.Sepolia,
  MARKET,
  "Test USD",
  "USDC",
  6,
  false,
  {} as unknown as Signer,
)

describe("useGenerateCapacityBarData", () => {
  it("clamps myLoan to totalSupply and otherLoans at zero when stale wrapped balance plus direct balance exceeds totalSupply", () => {
    const positions = { [MARKET.toLowerCase()]: token.parseAmount("80") }
    jest.mocked(useLenderWrappedPositions).mockReturnValue({
      positions,
      lastKnownPositions: positions,
      isLoading: false,
      hasUnavailablePositions: false,
    })

    const account = {
      market: {
        address: MARKET,
        chainId: SupportedChainId.Sepolia,
        underlyingToken: token,
        maxTotalSupply: token.parseAmount("200"),
        totalSupply: token.parseAmount("100"),
        maximumDeposit: token.parseAmount("100"),
        getTotalDebtBreakdown: () => ({ status: "healthy" }),
      },
      marketBalance: token.parseAmount("50"),
    } as unknown as MarketAccount

    const { result } = renderHook(() => useGenerateCapacityBarData(account))

    expect(result.current.myLoan.value.format()).toBe("100")
    expect(result.current.otherLoans.value.raw.isZero()).toBe(true)
    expect(result.current.otherLoans.value.gt(0)).toBe(false)
    expect(parseFloat(result.current.otherLoans.width)).toBe(0)
  })
})

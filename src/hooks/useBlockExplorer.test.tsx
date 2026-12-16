/* eslint-disable import/no-extraneous-dependencies */
import { renderHook } from "@testing-library/react"

import { NETWORKS } from "@/config/network"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"

import { useBlockExplorer } from "./useBlockExplorer"

jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: jest.fn(),
}))

describe("useBlockExplorer", () => {
  it("always uses selectedNetwork explorer URL even if wallet is on another chain", () => {
    jest
      .mocked(useSelectedNetwork)
      .mockReturnValue(
        NETWORKS.PlasmaMainnet as unknown as ReturnType<
          typeof useSelectedNetwork
        >,
      )

    const { result } = renderHook(() => useBlockExplorer())
    expect(result.current.baseUrl).toBe("https://plasmascan.to")
    expect(result.current.getAddressUrl("0xabc")).toBe(
      "https://plasmascan.to/address/0xabc",
    )
    expect(result.current.getTxUrl("0x123")).toBe(
      "https://plasmascan.to/tx/0x123",
    )
  })

  it("respects an explicit chainId override", () => {
    jest
      .mocked(useSelectedNetwork)
      .mockReturnValue(
        NETWORKS.PlasmaMainnet as unknown as ReturnType<
          typeof useSelectedNetwork
        >,
      )

    const { result } = renderHook(() =>
      useBlockExplorer({ chainId: NETWORKS.Mainnet.chainId }),
    )
    expect(result.current.baseUrl).toBe("https://etherscan.io")
  })
})

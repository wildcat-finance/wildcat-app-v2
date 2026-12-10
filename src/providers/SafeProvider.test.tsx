/* eslint-disable import/no-extraneous-dependencies */
import { useSafeAppsSDK } from "@safe-global/safe-apps-react-sdk"
import { render } from "@testing-library/react"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"

import { NETWORKS } from "@/config/network"
import {
  useIsSelectedNetworkRehydrated,
  useSelectedNetwork,
} from "@/hooks/useSelectedNetwork"
import { useAppDispatch } from "@/store/hooks"
import { setSelectedNetwork } from "@/store/slices/selectedNetworkSlice/selectedNetworkSlice"

import { SafeNetworkSync } from "./SafeProvider"

jest.mock("@safe-global/safe-apps-react-sdk", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
  useSafeAppsSDK: jest.fn(),
}))
jest.mock("./WagmiQueryProviders", () => ({
  useAutoConnect: jest.fn(),
}))
jest.mock("@/store/hooks", () => ({
  useAppDispatch: jest.fn(),
}))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: jest.fn(),
  useIsSelectedNetworkRehydrated: jest.fn(),
}))

describe("SafeNetworkSync", () => {
  const mockDispatch = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(useAppDispatch).mockReturnValue(mockDispatch)
    jest
      .mocked(useSelectedNetwork)
      .mockReturnValue(
        NETWORKS.Mainnet as unknown as ReturnType<typeof useSelectedNetwork>,
      )
    jest.mocked(useIsSelectedNetworkRehydrated).mockReturnValue(true)
  })

  it("auto-syncs selectedNetwork to safe.chainId when connected on a supported chain", () => {
    jest.mocked(useSafeAppsSDK).mockReturnValue({
      connected: true,
      safe: { chainId: SupportedChainId.PlasmaMainnet },
      sdk: {},
    } as unknown as ReturnType<typeof useSafeAppsSDK>)

    render(<SafeNetworkSync />)

    expect(mockDispatch).toHaveBeenCalledWith(
      setSelectedNetwork(SupportedChainId.PlasmaMainnet),
    )
  })

  it("does not dispatch before redux-persist rehydration completes", () => {
    jest.mocked(useIsSelectedNetworkRehydrated).mockReturnValue(false)
    jest.mocked(useSafeAppsSDK).mockReturnValue({
      connected: true,
      safe: { chainId: SupportedChainId.PlasmaMainnet },
      sdk: {},
    } as unknown as ReturnType<typeof useSafeAppsSDK>)

    render(<SafeNetworkSync />)

    expect(mockDispatch).not.toHaveBeenCalled()
  })

  it("does not dispatch when Safe is on an unsupported chain", () => {
    jest.mocked(useSafeAppsSDK).mockReturnValue({
      connected: true,
      safe: { chainId: 42161 },
      sdk: {},
    } as unknown as ReturnType<typeof useSafeAppsSDK>)

    render(<SafeNetworkSync />)

    expect(mockDispatch).not.toHaveBeenCalled()
  })
})

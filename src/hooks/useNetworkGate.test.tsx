/* eslint-disable import/no-extraneous-dependencies */
import { PropsWithChildren } from "react"

import { useSafeAppsSDK } from "@safe-global/safe-apps-react-sdk"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import { useAccount, useSwitchChain } from "wagmi"

import { NETWORKS } from "@/config/network"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { ROUTES } from "@/routes"
import { useAppDispatch } from "@/store/hooks"

import { useNetworkGate } from "./useNetworkGate"

jest.mock("viem", () => ({
  getAddress: (value: string) => value,
  isAddress: (value: string) => /^0x[a-fA-F0-9]{40}$/.test(value),
}))
jest.mock("next/navigation", () => ({
  usePathname: () => "/borrower/create-market",
}))
jest.mock("wagmi", () => ({
  useAccount: jest.fn(),
  useSwitchChain: jest.fn(),
}))
jest.mock("@/store/hooks", () => ({
  useAppDispatch: jest.fn(),
}))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: jest.fn(),
}))
jest.mock("@safe-global/safe-apps-react-sdk", () => ({
  useSafeAppsSDK: jest.fn(),
}))

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

describe("useNetworkGate", () => {
  const mockDispatch = jest.fn()
  const mockSwitchChainAsync = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(useAppDispatch).mockReturnValue(mockDispatch)
    jest
      .mocked(useSelectedNetwork)
      .mockReturnValue(
        NETWORKS.PlasmaMainnet as unknown as ReturnType<
          typeof useSelectedNetwork
        >,
      )
    jest.mocked(useSwitchChain).mockReturnValue({
      switchChainAsync: mockSwitchChainAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useSwitchChain>)
    jest.mocked(useSafeAppsSDK).mockReturnValue({
      connected: false,
      safe: undefined,
      sdk: undefined,
    } as unknown as ReturnType<typeof useSafeAppsSDK>)
  })

  it("still redirects to / when disconnected on wallet-required routes", () => {
    jest.mocked(useAccount).mockReturnValue({
      address: undefined,
      isConnected: false,
      chainId: undefined,
      chain: undefined,
    } as unknown as ReturnType<typeof useAccount>)

    const { result } = renderHook(
      () =>
        useNetworkGate({
          pathname: ROUTES.borrower.createMarket,
          includeAgreementStatus: false,
        }),
      { wrapper: createWrapper() },
    )

    expect(result.current.redirectPath).toBe("/")
  })
})

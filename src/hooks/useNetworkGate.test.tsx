/* eslint-disable import/no-extraneous-dependencies */
import { PropsWithChildren } from "react"

import { useSafeAppsSDK } from "@safe-global/safe-apps-react-sdk"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useAccount, useSwitchChain } from "wagmi"

import { toastError } from "@/components/Toasts"
import { NETWORKS } from "@/config/network"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { ROUTES } from "@/routes"
import { useAppDispatch } from "@/store/hooks"
import { setSelectedNetwork } from "@/store/slices/selectedNetworkSlice/selectedNetworkSlice"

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
jest.mock("@/components/Toasts", () => ({
  toastError: jest.fn(),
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

  it.each([
    ROUTES.borrower.createMarket,
    ROUTES.borrower.lendersList,
    ROUTES.lender.myMarkets,
    ROUTES.agreement,
    ROUTES.lender.agreement,
    ROUTES.lender.root,
  ])(
    "does not redirect away from %s when wallet is on the wrong network",
    (pathname) => {
      jest.mocked(useAccount).mockReturnValue({
        address: "0x1111111111111111111111111111111111111111",
        isConnected: true,
        chainId: SupportedChainId.Mainnet,
        chain: { id: 1, name: "Ethereum" },
      } as unknown as ReturnType<typeof useAccount>)

      const { result } = renderHook(
        () => useNetworkGate({ pathname, includeAgreementStatus: false }),
        { wrapper: createWrapper() },
      )

      expect(result.current.isWrongNetwork).toBe(true)
      expect(result.current.redirectPath).toBeNull()
    },
  )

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

  it("requests wallet switch to selectedChainId when desiredChainId is omitted and aborts on rejection", async () => {
    jest.mocked(useAccount).mockReturnValue({
      address: "0x1111111111111111111111111111111111111111",
      isConnected: true,
      chainId: SupportedChainId.Mainnet,
      chain: { id: 1, name: "Ethereum" },
    } as unknown as ReturnType<typeof useAccount>)
    mockSwitchChainAsync.mockRejectedValueOnce({ code: 4001 })

    const { result } = renderHook(
      () => useNetworkGate({ includeAgreementStatus: false }),
      { wrapper: createWrapper() },
    )

    let switched: boolean | undefined
    await act(async () => {
      switched = await result.current.requestSwitchNetwork()
    })

    expect(mockSwitchChainAsync).toHaveBeenCalledWith({
      chainId: SupportedChainId.PlasmaMainnet,
    })
    expect(switched).toBe(false)
    expect(mockDispatch).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/rejected/i))
  })

  it("dispatches setSelectedNetwork only after wallet switch succeeds", async () => {
    jest.mocked(useAccount).mockReturnValue({
      address: "0x1111111111111111111111111111111111111111",
      isConnected: true,
      chainId: SupportedChainId.PlasmaMainnet,
      chain: { id: 9745, name: "Plasma" },
    } as unknown as ReturnType<typeof useAccount>)
    mockSwitchChainAsync.mockResolvedValueOnce(undefined)

    const { result } = renderHook(
      () =>
        useNetworkGate({
          desiredChainId: SupportedChainId.Mainnet,
          includeAgreementStatus: false,
        }),
      { wrapper: createWrapper() },
    )

    let switched: boolean | undefined
    await act(async () => {
      switched = await result.current.requestSwitchNetwork()
    })

    expect(mockSwitchChainAsync).toHaveBeenCalledWith({
      chainId: SupportedChainId.Mainnet,
    })
    expect(switched).toBe(true)
    expect(mockDispatch).toHaveBeenCalledWith(
      setSelectedNetwork(SupportedChainId.Mainnet),
    )
  })

  it("refuses programmatic network switch inside a Safe on a different chain", async () => {
    jest.mocked(useAccount).mockReturnValue({
      address: "0x1111111111111111111111111111111111111111",
      isConnected: true,
      chainId: SupportedChainId.Mainnet,
    } as unknown as ReturnType<typeof useAccount>)
    jest.mocked(useSafeAppsSDK).mockReturnValue({
      connected: true,
      safe: { chainId: SupportedChainId.Mainnet },
      sdk: undefined,
    } as unknown as ReturnType<typeof useSafeAppsSDK>)

    const { result } = renderHook(
      () => useNetworkGate({ includeAgreementStatus: false }),
      { wrapper: createWrapper() },
    )

    let switched: boolean | undefined
    await act(async () => {
      switched = await result.current.requestSwitchNetwork()
    })

    expect(switched).toBe(false)
    expect(mockSwitchChainAsync).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/Safe/i))
  })
})

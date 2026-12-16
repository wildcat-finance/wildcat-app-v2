/* eslint-disable import/no-extraneous-dependencies */
import type { PropsWithChildren } from "react"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import {
  DepositStatus,
  KycBanks,
  KycMasks,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"

import { QueryKeys } from "@/config/query-keys"
import { getKycRegistryAddress } from "@/lib/kyc/deployments"
import { lenderKycApi } from "@/lib/lenderKyc/apiClient"
import {
  getVerifiedOnlyMarketAction,
  LenderMarketAction,
} from "@/utils/marketOnboarding"

import { useLenderVerificationStatus } from "./lenderVerificationContext"
import { LenderVerificationProvider } from "./LenderVerificationProvider"

const chainId = SupportedChainId.Sepolia
const address = "0x0000000000000000000000000000000000000001"
const readContract = jest.fn()

jest.mock("viem", () => jest.requireActual("ethers").utils)
jest.mock("wagmi", () => ({
  useAccount: () => ({ address, chainId, status: "connected" }),
  usePublicClient: () => ({ readContract }),
}))
jest.mock("next/navigation", () => ({ usePathname: () => "/lender" }))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: () => ({ chainId }),
}))
jest.mock("@/hooks/useWagmiHydrated", () => ({ useWagmiHydrated: () => true }))
jest.mock("@/hooks/useNetworkGate", () => ({ isLenderPath: () => true }))
jest.mock("@/hooks/useSafeMessageSigning", () => ({}))
jest.mock("@/hooks/useEthersSigner", () => ({}))

it("uses the onboarding signature for pending and the registry for verification", async () => {
  const queries = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const terms = {
    version: "1",
    label: "Verification terms",
    plaintextSha256: "a".repeat(64),
    effectiveDate: "2026-11-30",
  }
  const status = jest.spyOn(lenderKycApi, "getWalletStatus").mockResolvedValue({
    hasSigned: false,
    hasSavedRecord: false,
    currentTerms: terms,
    acceptedTerms: null,
  })
  readContract.mockResolvedValue(false)
  const { result, unmount } = renderHook(
    () =>
      getVerifiedOnlyMarketAction(
        DepositStatus.RequiresAccess,
        useLenderVerificationStatus(),
        "live",
      ),
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={queries}>
          <LenderVerificationProvider>{children}</LenderVerificationProvider>
        </QueryClientProvider>
      ),
    },
  )
  try {
    await waitFor(() =>
      expect(result.current).toBe(LenderMarketAction.GetVerified),
    )
    expect(readContract).toHaveBeenCalledTimes(1)
    expect(readContract).toHaveBeenCalledWith(
      expect.objectContaining({
        address: getKycRegistryAddress(chainId),
        functionName: "meetsBank",
        args: [address, KycBanks.core, KycMasks.verified, 0n],
      }),
    )
    expect(status).toHaveBeenCalledWith(address, chainId)

    // A lender can sign without giving us any optional profile fields.
    status.mockResolvedValue({
      hasSigned: true,
      hasSavedRecord: false,
      currentTerms: terms,
      acceptedTerms: terms,
    })
    const walletKey = QueryKeys.LenderKyc.GET_WALLET_STATUS(chainId, address)
    await act(() => queries.invalidateQueries({ queryKey: walletKey }))
    await waitFor(() =>
      expect(result.current).toBe(LenderMarketAction.VerificationInProgress),
    )

    // A failed refresh must not send a known signer back to Get Verified.
    status.mockRejectedValue(new Error("status unavailable"))
    await act(() => queries.invalidateQueries({ queryKey: walletKey }))
    expect(result.current).toBe(LenderMarketAction.VerificationInProgress)

    // Verification alone cannot override a live market denial.
    readContract.mockResolvedValue(true)
    await act(() =>
      queries.invalidateQueries({
        queryKey: QueryKeys.LenderKyc.GET_REGISTRY_STATUS(chainId, address),
      }),
    )
    await waitFor(() =>
      expect(result.current).toBe(LenderMarketAction.DepositUnavailable),
    )
  } finally {
    unmount()
    status.mockRestore()
    queries.clear()
  }
})

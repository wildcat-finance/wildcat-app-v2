"use client"

import type { ReactNode } from "react"

import { useQuery } from "@tanstack/react-query"
import { getDeploymentAddress, SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { usePathname } from "next/navigation"
import { getAddress } from "viem"
import { useAccount, usePublicClient } from "wagmi"

import { isLenderPath } from "@/hooks/useNetworkGate"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useWagmiHydrated } from "@/hooks/useWagmiHydrated"
import { readLenderVerificationStatus } from "@/lib/kyc/lenderPolicyStatus"
import { isServiceAgreementPath } from "@/utils/serviceAgreementParty"

import { VerificationContext } from "./lenderVerificationContext"

export function LenderVerificationProvider({
  children,
}: {
  children: ReactNode
}) {
  const pathname = usePathname()
  const { chainId } = useSelectedNetwork()
  const wallet = useAccount()
  const hydrated = useWagmiHydrated()
  const client = usePublicClient({ chainId })
  const account = wallet.address
  const enabled =
    isLenderPath(pathname) &&
    !isServiceAgreementPath(pathname) &&
    chainId === SupportedChainId.Sepolia &&
    hydrated &&
    wallet.status === "connected" &&
    wallet.chainId === chainId &&
    !!account &&
    !!client
  const status = useQuery({
    queryKey: ["lenderVerification", chainId, account],
    enabled,
    queryFn: () =>
      readLenderVerificationStatus(
        client!,
        getAddress(getDeploymentAddress(chainId, "KYCRegistry")),
        account!,
      ),
    staleTime: 30_000,
    refetchInterval: 30_000,
  })
  return (
    <VerificationContext.Provider
      value={enabled && status.isSuccess ? status.data : undefined}
    >
      {children}
    </VerificationContext.Provider>
  )
}

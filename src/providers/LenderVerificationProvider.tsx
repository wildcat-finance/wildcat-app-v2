"use client"

import type { ReactNode } from "react"

import { useQuery } from "@tanstack/react-query"
import {
  getDeploymentAddress,
  hasDeploymentAddress,
} from "@wildcatfi/wildcat-sdk"
import { usePathname } from "next/navigation"
import { getAddress } from "viem"
import { useAccount, usePublicClient } from "wagmi"

import { useLenderKycWalletStatus } from "@/app/[locale]/lender/hooks/useLenderKyc"
import { QueryKeys } from "@/config/query-keys"
import { isLenderPath } from "@/hooks/useNetworkGate"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useWagmiHydrated } from "@/hooks/useWagmiHydrated"
import {
  getLenderVerificationStatus,
  readLenderRegistryStatus,
} from "@/lib/kyc/lenderPolicyStatus"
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
  const active =
    isLenderPath(pathname) &&
    !isServiceAgreementPath(pathname) &&
    hydrated &&
    wallet.status === "connected" &&
    wallet.chainId === chainId &&
    !!account
  const hasRegistry = hasDeploymentAddress(chainId, "KYCRegistry")
  const registry = useQuery({
    queryKey: QueryKeys.LenderKyc.GET_REGISTRY_STATUS(chainId, account),
    enabled: active && hasRegistry && !!client,
    queryFn: () =>
      readLenderRegistryStatus(
        client!,
        getAddress(getDeploymentAddress(chainId, "KYCRegistry")),
        account!,
      ),
    staleTime: 30_000,
    refetchInterval: 30_000,
  })
  const signature = useLenderKycWalletStatus(
    active ? account : undefined,
    chainId,
  )
  const signatureFailed =
    signature.isError ||
    (signature.data === undefined && signature.errorUpdateCount > 0)
  const hasSigned = signatureFailed ? false : signature.data?.hasSigned
  const status = active
    ? getLenderVerificationStatus(hasRegistry ? registry.data : null, hasSigned)
    : undefined
  return (
    <VerificationContext.Provider value={status}>
      {children}
    </VerificationContext.Provider>
  )
}

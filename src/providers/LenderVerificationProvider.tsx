"use client"

import type { ReactNode } from "react"

import { useQuery } from "@tanstack/react-query"
import { usePathname } from "next/navigation"
import { useAccount, usePublicClient } from "wagmi"

import { useLenderKycWalletStatus } from "@/app/[locale]/lender/hooks/useLenderKyc"
import { QueryKeys } from "@/config/query-keys"
import { isLenderPath } from "@/hooks/useNetworkGate"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useWagmiHydrated } from "@/hooks/useWagmiHydrated"
import { getKycRegistryAddress } from "@/lib/kyc/deployments"
import {
  getLenderVerificationStatus,
  readLenderVerified,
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
  const registry = getKycRegistryAddress(chainId)
  const verification = useQuery({
    queryKey: QueryKeys.LenderKyc.GET_REGISTRY_STATUS(chainId, account),
    enabled: active && !!registry && !!client,
    queryFn: () => readLenderVerified(client!, registry!, account!),
    staleTime: 30_000,
    refetchInterval: 30_000,
  })
  const signature = useLenderKycWalletStatus(
    active ? account : undefined,
    chainId,
  )
  const hasSigned =
    signature.data?.hasSigned ??
    (signature.errorUpdateCount > 0 ? false : undefined)
  const status = active
    ? getLenderVerificationStatus(
        registry ? verification.data : false,
        hasSigned,
      )
    : undefined
  return (
    <VerificationContext.Provider value={status}>
      {children}
    </VerificationContext.Provider>
  )
}

import { KycBanks, KycMasks, kycRegistryAbi } from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"

import type { LenderKycVerificationState } from "@/lib/lenderKyc/types"

export function readLenderVerified(
  client: PublicClient,
  registry: Address,
  account: Address,
): Promise<boolean> {
  return client.readContract({
    address: registry,
    abi: kycRegistryAbi,
    functionName: "meetsBank",
    args: [account, KycBanks.core, KycMasks.verified, 0n],
  })
}

export function getLenderVerificationStatus(
  verified: boolean | undefined,
  hasSigned: boolean | undefined,
): LenderKycVerificationState | undefined {
  if (verified === undefined) return undefined
  if (verified) return "verified"
  // Anyone can register, and a sanctions sync can register a wallet too.
  if (hasSigned === undefined) return undefined
  return hasSigned ? "pending" : "notStarted"
}

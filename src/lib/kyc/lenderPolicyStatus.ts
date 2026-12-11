import { KycBanks, KycMasks, kycRegistryAbi } from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"

import type { LenderKycVerificationState } from "@/lib/lenderKyc/types"

export type LenderRegistryStatus = { registered: boolean; verified: boolean }

export async function readLenderRegistryStatus(
  client: PublicClient,
  registry: Address,
  account: Address,
): Promise<LenderRegistryStatus> {
  const contract = { address: registry, abi: kycRegistryAbi } as const
  const [registered, verified] = await client.multicall({
    allowFailure: false,
    contracts: [
      { ...contract, functionName: "isRegistered", args: [account] },
      {
        ...contract,
        functionName: "meetsBank",
        args: [account, KycBanks.core, KycMasks.verified, 0n],
      },
    ],
  })
  return { registered, verified }
}

export function getLenderVerificationStatus(
  registry: LenderRegistryStatus | null | undefined,
  hasSigned: boolean | undefined,
): LenderKycVerificationState | undefined {
  if (registry === undefined) return undefined
  if (registry?.verified) return "verified"
  if (registry?.registered || hasSigned) return "pending"
  return hasSigned === false ? "notStarted" : undefined
}

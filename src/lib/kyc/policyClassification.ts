/* eslint-disable no-bitwise */
import {
  KycBanks,
  KycMasks,
  kycRoleProviderFactoryAbi,
  kycRoleProviderV2Abi,
} from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"

export async function readVerifiedKycPolicies(
  client: PublicClient,
  factory: Address,
  providers: readonly Address[],
): Promise<ReadonlyMap<string, boolean | null>> {
  const results = await client.multicall({
    allowFailure: true,
    contracts: providers.flatMap((provider) => [
      {
        address: factory,
        abi: kycRoleProviderFactoryAbi,
        functionName: "isRoleProvider" as const,
        args: [provider] as const,
      },
      {
        address: provider,
        abi: kycRoleProviderV2Abi,
        functionName: "policies" as const,
      },
    ]),
  })
  return new Map(
    providers.map((provider, i) => {
      const isProvider = results[2 * i]
      const policies = results[2 * i + 1]
      let value: boolean | null
      if (isProvider.status === "failure") value = null
      else if (!isProvider.result) value = false
      else if (policies.status === "failure") value = null
      else
        value = (
          policies.result as readonly { bank: number; requiredMask: bigint }[]
        ).some(
          ({ bank, requiredMask }) =>
            bank === KycBanks.core && (requiredMask & KycMasks.verified) !== 0n,
        )
      return [provider.toLowerCase(), value]
    }),
  )
}

export async function readKycRoleProviders(
  client: PublicClient,
  factory: Address,
  providers: readonly Address[],
): Promise<ReadonlyMap<string, boolean | null>> {
  const results = await client.multicall({
    allowFailure: true,
    contracts: providers.map((provider) => ({
      address: factory,
      abi: kycRoleProviderFactoryAbi,
      functionName: "isRoleProvider" as const,
      args: [provider] as const,
    })),
  })
  return new Map(
    providers.map((provider, i) => {
      const result = results[i]
      return [
        provider.toLowerCase(),
        result.status === "failure" ? null : result.result,
      ]
    }),
  )
}

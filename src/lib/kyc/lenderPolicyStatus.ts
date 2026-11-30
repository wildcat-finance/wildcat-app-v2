import {
  kycRoleProviderFactoryAbi,
  kycRoleProviderV2Abi,
} from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"

export async function readLenderKycStatus(
  client: PublicClient,
  factory: Address,
  hooks: Address,
  policies: readonly Address[],
  account?: Address,
) {
  // A keeper update or expired flag can change the match. Read every policy at the same block.
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const [authorized, matches] = await Promise.all([
    client.readContract({
      address: factory,
      abi: kycRoleProviderFactoryAbi,
      functionName: "isHooksAuthorized",
      args: [hooks],
      blockNumber,
    }),
    account
      ? client.multicall({
          allowFailure: false,
          blockNumber,
          contracts: policies.map((address) => ({
            address,
            abi: kycRoleProviderV2Abi,
            functionName: "meetsPolicy" as const,
            args: [account] as const,
          })),
        })
      : undefined,
  ])
  return { authorized, matches }
}

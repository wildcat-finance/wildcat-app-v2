/* eslint-disable no-bitwise -- KYC policies use uint256 bitmasks. */
import {
  KycBanks,
  KycMasks,
  kycRegistryAbi,
  kycRoleProviderFactoryAbi,
  kycRoleProviderV2Abi,
} from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"

export type LenderVerificationStatus = "unregistered" | "pending" | "verified"

export async function readLenderVerificationStatus(
  client: PublicClient,
  registry: Address,
  account: Address,
): Promise<LenderVerificationStatus> {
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
  if (!registered) return "unregistered"
  return verified ? "verified" : "pending"
}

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
  return { authorized, matches, blockNumber }
}

// Use the provider's block for the explanation. Required flags expire, while a
// forbidden flag still applies until a keeper clears it.
export async function readKycPolicyGaps(
  client: PublicClient,
  registry: Address,
  account: Address,
  policies: readonly Address[],
  blockNumber: bigint,
) {
  const rules = await client.multicall({
    blockNumber,
    allowFailure: false,
    contracts: policies.map((address) => ({
      address,
      abi: kycRoleProviderV2Abi,
      functionName: "policies" as const,
    })),
  })
  const banks = [...new Set(rules.flat().map(({ bank }) => bank))]
  const requiredBits = banks.flatMap((bank) => {
    let mask = rules
      .flat()
      .reduce(
        (sum, rule) => (rule.bank === bank ? sum | rule.requiredMask : sum),
        0n,
      )
    const bits: { bank: number; bit: bigint }[] = []
    while (mask) {
      const bit = mask & -mask
      bits.push({ bank, bit })
      mask -= bit
    }
    return bits
  })
  const contract = { address: registry, abi: kycRegistryAbi } as const
  const [flags, active] = await Promise.all([
    client.multicall({
      blockNumber,
      allowFailure: false,
      contracts: banks.map((bank) => ({
        ...contract,
        functionName: "getFlags" as const,
        args: [account, bank] as const,
      })),
    }),
    client.multicall({
      blockNumber,
      allowFailure: false,
      contracts: requiredBits.map(({ bank, bit }) => ({
        ...contract,
        functionName: "meetsBank" as const,
        args: [account, bank, bit, 0n] as const,
      })),
    }),
  ])
  const missingByBank = new Map<number, bigint>()
  requiredBits.forEach(({ bank, bit }, i) => {
    if (!active[i])
      missingByBank.set(bank, (missingByBank.get(bank) ?? 0n) + bit)
  })
  return rules.map((policy) =>
    policy.map(({ bank, requiredMask, forbiddenMask }) => ({
      bank,
      missing: requiredMask & (missingByBank.get(bank) ?? 0n),
      forbidden: forbiddenMask & flags[banks.indexOf(bank)],
    })),
  )
}

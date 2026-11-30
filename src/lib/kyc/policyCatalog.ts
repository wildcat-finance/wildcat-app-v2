/* eslint-disable no-bitwise -- KYC policies use uint256 bitmasks. */
import {
  KycBanks,
  KycMasks,
  kycRoleProviderFactoryAbi,
  kycRoleProviderV2Abi,
  type KycBankPolicy,
} from "@wildcatfi/wildcat-sdk"
import { isAddress, zeroAddress, type Address, type PublicClient } from "viem"

export type SelectedKycPolicy = { address: string; name: string }

export const validKycSelection = (policies: readonly SelectedKycPolicy[]) =>
  policies.length > 0 &&
  policies.every(
    ({ address }) => isAddress(address) && address !== zeroAddress,
  ) &&
  new Set(policies.map(({ address }) => address.toLowerCase())).size ===
    policies.length

export const POLICY_FLAGS = {
  verified: "admin.kyc.flags.verified",
  retail: "admin.kyc.flags.retail",
  accredited: "admin.kyc.flags.accredited",
  institutional: "admin.kyc.flags.institutional",
  countryUS: "admin.kyc.flags.countryUS",
  countryNonUS: "admin.kyc.flags.countryNonUS",
  sourceSoma: "admin.kyc.flags.sourceSoma",
  sourceWildcat: "admin.kyc.flags.sourceWildcat",
} as const

export type PolicyFlag = keyof typeof POLICY_FLAGS
export type FlagRule = "required" | "forbidden" | "ignored"
export type FlagRules = Partial<Record<PolicyFlag, FlagRule>>
export const policyFlags = Object.keys(POLICY_FLAGS) as PolicyFlag[]

export function buildKycPolicy(rules: FlagRules): KycBankPolicy[] {
  let requiredMask = 0n
  // Official policies forbid the entire restriction band, including future assignments.
  let forbiddenMask: bigint = KycMasks.allRestrictions
  policyFlags.forEach((flag) => {
    if (rules[flag] === "required") requiredMask |= KycMasks[flag]
    if (rules[flag] === "forbidden") forbiddenMask |= KycMasks[flag]
  })
  return [{ bank: KycBanks.core, requiredMask, forbiddenMask }]
}

export const RESTRICTION_FLAGS = {
  blacklisted: "admin.kyc.flags.blacklisted",
  locked: "admin.kyc.flags.locked",
  paused: "admin.kyc.flags.paused",
  unknownRestriction: "admin.kyc.flags.unknownRestriction",
} as const

export function describeKycMask(
  bank: number,
  mask: bigint,
  t: (key: string, values?: Record<string, string | number>) => string,
): string[] {
  let remaining = mask
  const labels: string[] = []
  if (bank === KycBanks.core) {
    if ((remaining & KycMasks.allRestrictions) === KycMasks.allRestrictions) {
      labels.push(t("admin.kyc.flags.allRestrictions"))
      remaining &= ~KycMasks.allRestrictions
    }
    const flags = { ...RESTRICTION_FLAGS, ...POLICY_FLAGS }
    const keys = Object.keys(flags) as (keyof typeof flags)[]
    keys.forEach((flag) => {
      if (remaining & KycMasks[flag]) {
        labels.push(t(flags[flag]))
        remaining &= ~KycMasks[flag]
      }
    })
  }
  if (remaining) {
    labels.push(
      t("admin.kyc.bankMask", { bank, mask: `0x${remaining.toString(16)}` }),
    )
  }
  return labels
}

export const POLICIES_PER_PAGE = 8

/** The deployment form needs each attachable policy's address and name. */
export async function readAttachableKycPolicies(
  client: PublicClient,
  factory: Address,
) {
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const contract = { address: factory, abi: kycRoleProviderFactoryAbi } as const
  const addresses = await client.readContract({
    ...contract,
    blockNumber,
    functionName: "getRoleProviders",
    args: [],
  })
  const enabled = await client.multicall({
    blockNumber,
    allowFailure: false,
    contracts: addresses.map((address) => ({
      ...contract,
      functionName: "isProviderAttachmentEnabled" as const,
      args: [address] as const,
    })),
  })
  const attachable = addresses.filter((_, i) => enabled[i]).reverse()
  const names = await client.multicall({
    blockNumber,
    allowFailure: false,
    contracts: attachable.map((address) => ({
      address,
      abi: kycRoleProviderV2Abi,
      functionName: "name" as const,
    })),
  })
  return attachable.map((address, i) => ({ address, name: names[i] }))
}

export async function readKycPolicyPage(
  client: PublicClient,
  factory: Address,
  page: number,
) {
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const contract = {
    address: factory,
    abi: kycRoleProviderFactoryAbi,
    blockNumber,
  } as const
  const count = await client.readContract({
    ...contract,
    functionName: "getRoleProvidersCount",
  })
  const size = BigInt(POLICIES_PER_PAGE)
  // The factory appends policies in deployment order. Read newest first.
  const end = count - BigInt(page - 1) * size
  const addresses =
    end > 0n
      ? await client.readContract({
          ...contract,
          functionName: "getRoleProviders",
          args: [end > size ? end - size : 0n, end],
        })
      : []
  const policies = await Promise.all(
    [...addresses].reverse().map(async (address) => {
      const provider = { address, abi: kycRoleProviderV2Abi } as const
      const [name, banks, attachmentEnabled] = await client.multicall({
        blockNumber,
        allowFailure: false,
        contracts: [
          { ...provider, functionName: "name" },
          { ...provider, functionName: "policies" },
          {
            address: factory,
            abi: kycRoleProviderFactoryAbi,
            functionName: "isProviderAttachmentEnabled",
            args: [address],
          },
        ],
      })
      return { address, name, banks, attachmentEnabled }
    }),
  )
  return { policies, pages: Number((count + size - 1n) / size) }
}

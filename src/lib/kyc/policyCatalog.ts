/* eslint-disable no-bitwise */
import {
  KycBanks,
  KycMasks,
  kycRoleProviderFactoryAbi,
  kycRoleProviderV2Abi,
  type KycBankPolicy,
} from "@wildcatfi/wildcat-sdk"
import {
  encodeAbiParameters,
  encodeFunctionData,
  isAddress,
  keccak256,
  parseAbiParameters,
  zeroAddress,
  type Address,
  type Hex,
  type PublicClient,
} from "viem"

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
  let forbiddenMask: bigint = KycMasks.allRestrictions
  policyFlags.forEach((flag) => {
    if (rules[flag] === "required") requiredMask |= KycMasks[flag]
    if (rules[flag] === "forbidden") forbiddenMask |= KycMasks[flag]
  })
  return [{ bank: KycBanks.core, requiredMask, forbiddenMask }]
}

const policyParameters = parseAbiParameters(
  "(uint16 bank, uint256 requiredMask, uint256 forbiddenMask)[] policies",
)

export const getKycPolicyHash = (policies: readonly KycBankPolicy[]): Hex =>
  keccak256(encodeAbiParameters(policyParameters, [policies]))

export function buildDeployKycPolicyTx(
  factory: Address,
  name: string,
  policies: readonly KycBankPolicy[],
): { to: Address; data: Hex } {
  return {
    to: factory,
    data: encodeFunctionData({
      abi: kycRoleProviderFactoryAbi,
      functionName: "deployRoleProvider",
      args: [name, policies],
    }),
  }
}

export const RESTRICTION_FLAGS = {
  blacklisted: "admin.kyc.flags.blacklisted",
  locked: "admin.kyc.flags.locked",
  paused: "admin.kyc.flags.paused",
  unknownRestriction: "admin.kyc.flags.unknownRestriction",
} as const

type Translate = (
  key: string,
  values?: Record<string, string | number>,
) => string
const flagLabels = { ...RESTRICTION_FLAGS, ...POLICY_FLAGS }

export function describeKycMask(
  bank: number,
  mask: bigint,
  t: Translate,
): string[] {
  let remaining = mask
  const labels: string[] = []
  if (bank === KycBanks.core) {
    if ((remaining & KycMasks.allRestrictions) === KycMasks.allRestrictions) {
      labels.push(t("admin.kyc.flags.allRestrictions"))
      remaining &= ~KycMasks.allRestrictions
    }
    const keys = Object.keys(flagLabels) as (keyof typeof flagLabels)[]
    keys.forEach((flag) => {
      if (remaining & KycMasks[flag]) {
        labels.push(t(flagLabels[flag]))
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

const audienceLabels = {
  countryUS: "borrower.kyc.usLenders",
  countryNonUS: "borrower.kyc.nonUsLenders",
  accredited: "borrower.kyc.accreditationRequired",
  institutional: "borrower.kyc.institutionsOnly",
  retail: "borrower.kyc.retailOnly",
  sourceSoma: POLICY_FLAGS.sourceSoma,
  sourceWildcat: POLICY_FLAGS.sourceWildcat,
  verified: POLICY_FLAGS.verified,
  ...RESTRICTION_FLAGS,
} as const
const audienceFlags = Object.keys(
  audienceLabels,
) as (keyof typeof audienceLabels)[]

export function describeKycAudience(
  banks: readonly KycBankPolicy[],
  t: Translate,
) {
  const { requiredMask = 0n, forbiddenMask = 0n } =
    banks.find(({ bank }) => bank === KycBanks.core) ?? {}
  const countries = KycMasks.countryUS | KycMasks.countryNonUS
  let required = requiredMask & ~KycMasks.verified
  let forbidden = forbiddenMask
  const details: string[] = []
  if ((forbidden & KycMasks.allRestrictions) === KycMasks.allRestrictions)
    forbidden &= ~KycMasks.allRestrictions
  if (required & countries && forbidden & countries) {
    const group =
      required & KycMasks.countryUS
        ? t("borrower.kyc.usLenders")
        : t("borrower.kyc.nonUsLenders")
    details.push(t("borrower.kyc.only", { group }))
    required &= ~countries
    forbidden &= ~countries
  } else if ((required & countries) === countries) {
    details.push(t("borrower.kyc.bothCountryFlags"))
    required &= ~countries
  }
  audienceFlags.forEach((flag) => {
    const bit = KycMasks[flag]
    if (required & bit) details.push(t(audienceLabels[flag]))
    if (forbidden & bit)
      details.push(t("borrower.kyc.excluded", { group: t(flagLabels[flag]) }))
    required &= ~bit
    forbidden &= ~bit
  })
  if (
    required ||
    forbidden ||
    banks.some(({ bank }) => bank !== KycBanks.core)
  ) {
    details.push(t("borrower.kyc.additionalRules"))
  } else if (!details.length) {
    return t("borrower.kyc.anyAudience")
  } else if (!((requiredMask | forbiddenMask) & countries)) {
    details.unshift(t("borrower.kyc.anyCountry"))
  }
  return details.join(" · ")
}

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
  const providers = attachable.map((address) => ({
    address,
    abi: kycRoleProviderV2Abi,
  }))
  const [names, banks] = await Promise.all([
    client.multicall({
      blockNumber,
      allowFailure: false,
      contracts: providers.map((provider) => ({
        ...provider,
        functionName: "name" as const,
      })),
    }),
    client.multicall({
      blockNumber,
      allowFailure: false,
      contracts: providers.map((provider) => ({
        ...provider,
        functionName: "policies" as const,
      })),
    }),
  ])
  return attachable.map((address, i) => ({
    address,
    name: names[i],
    banks: banks[i],
  }))
}

export const POLICIES_PER_PAGE = 8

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

export const requiresVerified = (banks: readonly KycBankPolicy[]) =>
  banks.some(
    ({ bank, requiredMask }) =>
      bank === KycBanks.core && (requiredMask & KycMasks.verified) !== 0n,
  )

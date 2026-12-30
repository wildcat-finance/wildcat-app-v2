/* eslint-disable no-bitwise */
import {
  KycBanks,
  KycMasks,
  KycSources,
  kycRegistryAbi,
  type SupportedChainId,
} from "@wildcatfi/wildcat-sdk"
import {
  encodeFunctionData,
  type Address,
  type Hex,
  type PublicClient,
} from "viem"

import { NETWORKS_BY_ID } from "@/config/network"

import { POLICY_FLAGS, RESTRICTION_FLAGS } from "./policyCatalog"

export const LENDER_FLAGS = { ...POLICY_FLAGS, ...RESTRICTION_FLAGS }
export type LenderFlag = keyof typeof LENDER_FLAGS
export type LenderFlagEdits = Partial<
  Record<LenderFlag | "sanctioned", boolean>
>
export const EDITABLE_LENDER_MASK = (
  Object.keys(LENDER_FLAGS) as LenderFlag[]
).reduce((mask, flag) => mask | KycMasks[flag], 0n)

export const FLAG_GROUPS = [
  {
    title: "admin.registry.verification",
    flags: ["verified", "retail", "accredited", "institutional"],
  },
  {
    title: "admin.registry.jurisdiction",
    flags: ["countryUS", "countryNonUS"],
  },
  {
    title: "admin.registry.restrictions",
    flags: ["blacklisted", "locked", "paused", "unknownRestriction"],
  },
  {
    title: "admin.registry.provenance",
    flags: ["sourceSoma", "sourceWildcat"],
  },
] as const satisfies readonly { title: string; flags: readonly LenderFlag[] }[]

export function changeLenderFlag(
  edits: LenderFlagEdits,
  flag: keyof LenderFlagEdits,
  enabled: boolean,
) {
  const next = { ...edits, [flag]: enabled }
  if (enabled && flag === "countryUS") next.countryNonUS = false
  if (enabled && flag === "countryNonUS") next.countryUS = false
  return next
}

export function lenderFlagUpdate(current: bigint, edits: LenderFlagEdits) {
  const changed = Object.keys(edits) as (keyof LenderFlagEdits)[]
  const flags = changed.reduce(
    (mask, flag) =>
      edits[flag] ? mask | KycMasks[flag] : mask & ~KycMasks[flag],
    current,
  )
  const setMask = flags & ~current
  let clearMask = current & ~flags
  if (setMask & KycMasks.countryUS) clearMask |= KycMasks.countryNonUS
  if (setMask & KycMasks.countryNonUS) clearMask |= KycMasks.countryUS
  return { flags, setMask, clearMask }
}

export async function readRegisteredKycLenders(
  client: PublicClient,
  registry: Address,
) {
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const lenders: Address[] = []
  const pageSize = 200n
  for (;;) {
    const start = BigInt(lenders.length)
    // eslint-disable-next-line no-await-in-loop
    const page = await client.readContract({
      abi: kycRegistryAbi,
      address: registry,
      blockNumber,
      functionName: "getRegisteredLenders",
      args: [start, start + pageSize],
    })
    lenders.push(...page)
    if (BigInt(page.length) < pageSize) return lenders
  }
}

export async function readKycLenderBank(
  client: PublicClient,
  registry: Address,
  account: Address,
  bank: number,
) {
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const contract = {
    address: registry,
    abi: kycRegistryAbi,
    blockNumber,
  } as const
  const [registered, flags, expiringMask] = await Promise.all([
    client.readContract({
      ...contract,
      functionName: "isRegistered",
      args: [account],
    }),
    client.readContract({
      ...contract,
      functionName: "getFlags",
      args: [account, bank],
    }),
    client.readContract({
      ...contract,
      functionName: "getExpiringMask",
      args: [account, bank],
    }),
  ])
  const bits: number[] = []
  for (let bit = 0, mask = expiringMask; mask !== 0n; bit += 1, mask >>= 1n) {
    if (mask & 1n) bits.push(bit)
  }
  const expiries = await Promise.all(
    bits.map(async (bit) => ({
      bit,
      expiresAt: await client.readContract({
        ...contract,
        functionName: "getBitExpiry",
        args: [account, bank, bit],
      }),
    })),
  )
  return { blockNumber, registered, flags, expiringMask, expiries }
}

const testnetOnly =
  KycMasks.sanctioned | KycMasks.sourceSoma | KycMasks.sourceWildcat

export const canUpdateCoreFlags = (chainId: SupportedChainId, mask: bigint) =>
  NETWORKS_BY_ID[chainId]?.isTestnet === true || (mask & testnetOnly) === 0n

export function buildSyncCoreFlagsTx(
  chainId: SupportedChainId,
  registry: Address,
  account: Address,
  setMask: bigint,
  clearMask: bigint,
): { to: Address; data: Hex } {
  if (!canUpdateCoreFlags(chainId, setMask | clearMask)) {
    throw new Error(
      "Manual sanctions and data source changes are testnet only.",
    )
  }
  return {
    to: registry,
    data: encodeFunctionData({
      abi: kycRegistryAbi,
      functionName: "syncFlags",
      args: [
        [],
        [
          {
            account,
            bank: KycBanks.core,
            setMask,
            clearMask,
            sourceId: KycSources.wildcat,
          },
        ],
        [],
      ],
    }),
  }
}

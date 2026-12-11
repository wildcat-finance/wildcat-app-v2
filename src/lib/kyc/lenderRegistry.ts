/* eslint-disable no-bitwise -- The registry stores flags in uint256 banks. */
import { KycMasks, kycRegistryAbi } from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"

import { POLICY_FLAGS, RESTRICTION_FLAGS } from "./policyCatalog"

export const LENDER_FLAGS = { ...POLICY_FLAGS, ...RESTRICTION_FLAGS }
export type LenderFlag = keyof typeof LENDER_FLAGS
export type LenderFlagEdits = Partial<Record<LenderFlag, boolean>>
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
  flag: LenderFlag,
  enabled: boolean,
) {
  const next = { ...edits, [flag]: enabled }
  if (enabled && flag === "countryUS") next.countryNonUS = false
  if (enabled && flag === "countryNonUS") next.countryUS = false
  return next
}

export function lenderFlagUpdate(current: bigint, edits: LenderFlagEdits) {
  const changed = Object.keys(edits) as LenderFlag[]
  const flags = changed.reduce(
    (mask, flag) =>
      edits[flag] ? mask | KycMasks[flag] : mask & ~KycMasks[flag],
    current,
  )
  const setMask = flags & ~current
  let clearMask = current & ~flags
  // Clear the opposite country in the same write even if another keeper set it after our read.
  if (setMask & KycMasks.countryUS) clearMask |= KycMasks.countryNonUS
  if (setMask & KycMasks.countryNonUS) clearMask |= KycMasks.countryUS
  return { flags, setMask, clearMask }
}

export async function readRegisteredKycLenders(
  client: PublicClient,
  registry: Address,
) {
  // Pruning moves the last wallet into the removed slot. Pin range reads to one block.
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const lenders: Address[] = []
  const pageSize = 200n
  for (;;) {
    const start = BigInt(lenders.length)
    // eslint-disable-next-line no-await-in-loop -- The next range depends on the length returned.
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

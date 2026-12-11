import {
  decodeHooksConfig,
  getDeploymentAddress,
  hooksFactoryV2_5Abi as hooksFactoryAbi,
  iOpenTermHooksAbi,
  kycRoleProviderFactoryAbi,
  prepareAuthorizeKycHooks,
  type KycClosedMarketClaim,
  type PartialTransaction,
  SupportedChainId,
  wildcatMarketV2_5Abi as marketAbi,
} from "@wildcatfi/wildcat-sdk"
import {
  getAddress,
  isAddressEqual,
  sliceHex,
  toHex,
  zeroAddress,
  type Address,
  type PublicClient,
} from "viem"

import { type SelectedKycPolicy, validKycSelection } from "./policyCatalog"

export const sepoliaKycFactory = getAddress(
  getDeploymentAddress(SupportedChainId.Sepolia, "KYCRoleProviderFactory"),
)

const kyc = {
  address: sepoliaKycFactory,
  abi: kycRoleProviderFactoryAbi,
} as const

export type KycReclaimableHooks = {
  hooks: Address
  approved: number
  deployed: number
  closed: number[]
}

async function readKycReclaimableMarkets(
  client: PublicClient,
  borrower: Address,
  blockNumber?: bigint,
): Promise<KycReclaimableHooks[]> {
  const [enabled, count] = await client.multicall({
    blockNumber,
    allowFailure: false,
    contracts: [
      { ...kyc, functionName: "slotReclamationEnabled" },
      {
        ...kyc,
        functionName: "getBorrowerAuthorizedHooksCount",
        args: [borrower],
      },
    ],
  })
  if (!enabled || count === 0n) return []
  const hooksList = await client.readContract({
    ...kyc,
    blockNumber,
    functionName: "getBorrowerAuthorizedHooks",
    args: [borrower, 0n, count],
  })
  const records = await client.multicall({
    blockNumber,
    allowFailure: false,
    contracts: hooksList.map((hooks) => ({
      ...kyc,
      functionName: "getHooksAuthorization" as const,
      args: [hooks] as const,
    })),
  })
  const marketLists = await client.multicall({
    blockNumber,
    allowFailure: false,
    contracts: hooksList.map((hooks, i) => ({
      address: records[i].hooksFactory,
      abi: hooksFactoryAbi,
      functionName: "getMarketsForHooksInstance" as const,
      args: [hooks] as const,
    })),
  })
  const markets = marketLists.flat()
  if (!markets.length) return []
  const states = await client.multicall({
    blockNumber,
    allowFailure: false,
    contracts: markets.flatMap((market) => [
      {
        address: market,
        abi: marketAbi,
        functionName: "isClosed" as const,
      },
      {
        ...kyc,
        functionName: "closedMarketReclaimed" as const,
        args: [market] as const,
      },
    ]),
  })
  let offset = 0
  return hooksList
    .map((hooks, i) => {
      const list = marketLists[i]
      const closed = list.flatMap((_, index) => {
        const at = (offset + index) * 2
        return states[at] && !states[at + 1] ? [index] : []
      })
      offset += list.length
      return {
        hooks,
        approved: records[i].approvedMarketCount,
        deployed: list.length,
        closed,
      }
    })
    .filter(({ closed }) => closed.length > 0)
}

export function selectKycReclaimClaims(
  reclaimable: readonly KycReclaimableHooks[],
  needed: number,
  target?: Address,
  targetEnough = needed,
): { claims: KycClosedMarketClaim[]; freed: number; targetFreed: number } {
  const claims: KycClosedMarketClaim[] = []
  let freed = 0
  let targetFreed = 0
  const isTarget = (hooks: Address) => !!target && isAddressEqual(hooks, target)
  const claim = (hooksInstance: Address, index: number) =>
    claims.push({ hooksInstance, marketIndex: BigInt(index) })
  const ordered = [...reclaimable].sort(
    (a, b) => Number(isTarget(b.hooks)) - Number(isTarget(a.hooks)),
  )
  ordered.forEach((entry) => {
    if (isTarget(entry.hooks)) {
      entry.closed.forEach((index) => {
        if (freed >= needed || targetFreed >= targetEnough) return
        claim(entry.hooks, index)
        freed += 1
        targetFreed += 1
      })
      return
    }
    if (targetFreed >= targetEnough) return
    let ceiling = entry.approved
    let absorb = Math.max(0, entry.deployed - entry.approved)
    if (freed >= needed || entry.closed.length <= absorb) return
    entry.closed.forEach((index) => {
      if (freed >= needed || index >= ceiling) return
      claim(entry.hooks, index)
      if (absorb > 0) {
        absorb -= 1
        ceiling += 1
      } else {
        freed += 1
      }
    })
  })
  return { claims, freed, targetFreed }
}

async function readKycSlots(
  client: PublicClient,
  borrower: Address,
  hooksFactory: Address,
  blockNumber?: bigint,
) {
  const [allowance, used, factoryApproved] = await client.multicall({
    blockNumber,
    allowFailure: false,
    contracts: [
      { ...kyc, functionName: "borrowerAllowance", args: [borrower] },
      { ...kyc, functionName: "usedSlots", args: [borrower] },
      { ...kyc, functionName: "isApprovedHooksFactory", args: [hooksFactory] },
    ],
  })
  return {
    allowance,
    used,
    headroom: allowance - used,
    free: Math.max(0, allowance - used),
    factoryApproved,
  }
}

async function readKycReclaim(
  client: PublicClient,
  borrower: Address,
  needed: number,
  target: Address | undefined,
  targetEnough: number,
  blockNumber: bigint | undefined,
) {
  if (needed <= 0 || targetEnough === 0)
    return { claims: [], freed: 0, targetFreed: 0 }
  const reclaimable = await readKycReclaimableMarkets(
    client,
    borrower,
    blockNumber,
  )
  return selectKycReclaimClaims(reclaimable, needed, target, targetEnough)
}

export async function readKycCapacity(
  client: PublicClient,
  borrower: Address,
  hooksFactory: Address,
  atBlock?: bigint,
) {
  const blockNumber = atBlock ?? (await client.getBlockNumber({ cacheTime: 0 }))
  const slots = await readKycSlots(client, borrower, hooksFactory, blockNumber)
  const { freed } = await readKycReclaim(
    client,
    borrower,
    1 - slots.headroom,
    undefined,
    1,
    blockNumber,
  )
  return {
    ...slots,
    reusable: freed,
    available: Math.max(0, slots.headroom + freed),
  }
}

export async function checkNewKycMarket(
  client: PublicClient,
  borrower: Address,
  hooksFactory: Address,
  policies: readonly SelectedKycPolicy[],
) {
  if (!validKycSelection(policies))
    throw Error("Select at least one distinct KYC policy.")
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const [capacity, enabled] = await Promise.all([
    readKycCapacity(client, borrower, hooksFactory, blockNumber),
    client.multicall({
      blockNumber,
      allowFailure: false,
      contracts: policies.map(({ address }) => ({
        ...kyc,
        functionName: "isProviderAttachmentEnabled" as const,
        args: [getAddress(address)] as const,
      })),
    }),
  ])
  if (!capacity.factoryApproved)
    throw Error("This market factory is not approved for KYC.")
  if (!capacity.available)
    throw Error("No KYC market slots are available for this borrower.")
  // The KYC factory enables attachment only for policies it deployed.
  if (enabled.some((active) => !active))
    throw Error(
      "A selected KYC policy is unavailable. Review the policy selection.",
    )
}

export type KycHooksTarget = { hooks: Address; hooksFactory: Address }

export async function getMarketKycHooks(
  client: PublicClient,
  market: Address,
): Promise<KycHooksTarget> {
  const contract = { address: market, abi: marketAbi } as const
  const [hooksFactory, config] = await client.multicall({
    allowFailure: false,
    contracts: [
      { ...contract, functionName: "factory" },
      { ...contract, functionName: "hooks" },
    ],
  })
  return {
    hooksFactory,
    hooks: getAddress(decodeHooksConfig(config).hooksAddress),
  }
}

export async function readKycMarketAuthorization(
  client: PublicClient,
  { hooks, hooksFactory }: KycHooksTarget,
  reserveNext: boolean,
) {
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const instance = { address: hooks, abi: iOpenTermHooksAbi } as const
  const providers = await client.readContract({
    ...instance,
    blockNumber,
    functionName: "getPullProviders",
  })
  if (!providers.length) return null
  const official = await client.multicall({
    blockNumber,
    allowFailure: false,
    contracts: providers.map((word) => ({
      ...kyc,
      functionName: "isRoleProvider" as const,
      // RoleProvider packs the address between a four-byte TTL and eight bytes of indices.
      args: [getAddress(sliceHex(toHex(word, { size: 32 }), 4, 24))] as const,
    })),
  })
  if (!official.some(Boolean)) return null
  const [borrower, count, record] = await client.multicall({
    blockNumber,
    allowFailure: false,
    contracts: [
      { ...instance, functionName: "borrower" },
      {
        address: hooksFactory,
        abi: hooksFactoryAbi,
        functionName: "getMarketsForHooksInstanceCount",
        args: [hooks],
      },
      { ...kyc, functionName: "getHooksAuthorization", args: [hooks] },
    ],
  })
  const slots = await readKycSlots(client, borrower, hooksFactory, blockNumber)
  const target = Number(count) + Number(reserveNext)
  const slotsNeeded = Math.max(0, target - record.approvedMarketCount)
  const reclaim = await readKycReclaim(
    client,
    borrower,
    slotsNeeded - slots.headroom,
    hooks,
    slotsNeeded,
    blockNumber,
  )
  const available = Math.max(0, slots.headroom + reclaim.freed)
  const enoughSlots =
    slotsNeeded <= available || reclaim.targetFreed >= slotsNeeded
  const covered =
    slotsNeeded === 0 &&
    record.approvedMarketCount > record.reclaimedMarketCount
  const canAuthorize =
    slotsNeeded > 0 &&
    enoughSlots &&
    target <= 0xffffffff &&
    slots.factoryApproved &&
    (record.borrower === zeroAddress ||
      isAddressEqual(record.borrower, borrower))
  return {
    hooks,
    hooksFactory,
    borrower,
    target,
    slotsNeeded,
    covered,
    canAuthorize,
    enoughSlots,
    onlyKycPullProviders: official.every(Boolean),
    ...slots,
    reusable: reclaim.freed,
    available,
    claims: reclaim.claims,
  }
}

/** During deployment the borrower authorizes one slot for the market’s new hooks. */
export async function authorizeDeployedKycMarket(
  client: PublicClient,
  market: Address,
  expectedBorrower: Address,
  expectedFactory: Address,
  submit: (tx: PartialTransaction) => Promise<void>,
) {
  const target = await getMarketKycHooks(client, market)
  if (!isAddressEqual(target.hooksFactory, expectedFactory))
    throw Error("The market uses a different hooks factory.")
  const state = await readKycMarketAuthorization(client, target, false)
  if (!state)
    throw Error("No official KYC policy is attached to the deployed market.")
  if (!isAddressEqual(state.borrower, expectedBorrower))
    throw Error("The hooks administrator has changed.")
  if (state.covered) return
  if (state.target !== 1 || state.slotsNeeded !== 1)
    throw Error(
      "Review the shared hooks slot count on the borrower market page.",
    )
  if (!state.canAuthorize)
    throw Error(
      "The borrower cannot authorize this KYC slot. Check the allowance and hooks factory.",
    )
  await submit(
    prepareAuthorizeKycHooks(
      sepoliaKycFactory,
      target.hooksFactory,
      target.hooks,
      1,
      state.claims,
    ),
  )
  // A wallet can replace a pending transaction. Confirm the slot before reporting deployment success.
  const active = await client.readContract({
    ...kyc,
    functionName: "isHooksAuthorized",
    args: [target.hooks],
    blockNumber: await client.getBlockNumber({ cacheTime: 0 }),
  })
  if (!active) throw Error("The market’s hooks still need KYC authorization.")
}

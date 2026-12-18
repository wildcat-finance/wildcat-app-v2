import {
  decodeHooksConfig,
  typechain,
  kycRoleProviderFactoryAbi,
  type KycClosedMarketClaim,
} from "@wildcatfi/wildcat-sdk"
import {
  encodeFunctionData,
  getAddress,
  isAddressEqual,
  parseAbi,
  sliceHex,
  toHex,
  zeroAddress,
  type Address,
  type Hex,
  type PublicClient,
} from "viem"

import { type SelectedKycPolicy, validKycSelection } from "./policyCatalog"

export type KycCheckErrorCode =
  | "factoryUnavailable"
  | "noSlot"
  | "policyUnavailable"
  | "connectBorrower"
  | "readError"
  | "reserveHelp"

export class KycCheckError extends Error {
  code: KycCheckErrorCode

  values?: Record<string, number | string>

  constructor(
    code: KycCheckErrorCode,
    values?: Record<string, number | string>,
  ) {
    super(code)
    this.name = "KycCheckError"
    this.code = code
    this.values = values
  }
}

const kycContract = (factory: Address) =>
  ({ address: factory, abi: kycRoleProviderFactoryAbi }) as const

export type { KycClosedMarketClaim }

export type KycReclaimableHooks = {
  hooks: Address
  approved: number
  deployed: number
  closed: number[]
}

const marketStateAbi = parseAbi([
  "function isClosed() view returns (bool)",
  "function scaledTotalSupply() view returns (uint256)",
])

export async function readKycReclaimableMarkets(
  client: PublicClient,
  factory: Address,
  borrower: Address,
  blockNumber?: bigint,
): Promise<KycReclaimableHooks[]> {
  const kyc = kycContract(factory)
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
      abi: typechain.HooksFactory__factory.abi,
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
        abi: marketStateAbi,
        functionName: "isClosed" as const,
      },
      {
        address: market,
        abi: marketStateAbi,
        functionName: "scaledTotalSupply" as const,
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
        const at = (offset + index) * 3
        const isClosed = states[at]
        const scaledSupply = states[at + 1]
        const reclaimed = states[at + 2]
        return isClosed && scaledSupply === 0n && !reclaimed ? [index] : []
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
  factory: Address,
  borrower: Address,
  hooksFactory: Address,
  blockNumber?: bigint,
) {
  const kyc = kycContract(factory)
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
  factory: Address,
  borrower: Address,
  needed: number,
  target: Address | undefined,
  targetEnough: number,
  blockNumber: bigint | undefined,
) {
  if (needed <= 0) return { claims: [], freed: 0, targetFreed: 0 }
  const reclaimable = await readKycReclaimableMarkets(
    client,
    factory,
    borrower,
    blockNumber,
  )
  return selectKycReclaimClaims(reclaimable, needed, target, targetEnough)
}

export async function readKycCapacity(
  client: PublicClient,
  factory: Address,
  borrower: Address,
  hooksFactory: Address,
  blockNumber?: bigint,
) {
  const slots = await readKycSlots(
    client,
    factory,
    borrower,
    hooksFactory,
    blockNumber,
  )
  const { freed } = await readKycReclaim(
    client,
    factory,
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
  factory: Address,
  borrower: Address,
  hooksFactory: Address,
  policies: readonly SelectedKycPolicy[],
): Promise<void> {
  if (!validKycSelection(policies)) throw new KycCheckError("policyUnavailable")
  const kyc = kycContract(factory)
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const [capacity, enabled] = await Promise.all([
    readKycCapacity(client, factory, borrower, hooksFactory, blockNumber),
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
  if (!capacity.factoryApproved) throw new KycCheckError("factoryUnavailable")
  if (!capacity.available)
    throw new KycCheckError("noSlot", {
      used: capacity.used,
      allowance: capacity.allowance,
    })
  if (enabled.some((active) => !active))
    throw new KycCheckError("policyUnavailable")
}

export type KycHooksTarget = { hooks: Address; hooksFactory: Address }

const marketHooksAbi = parseAbi(["function hooks() view returns (uint256)"])

const providerAddress = (word: bigint) =>
  getAddress(sliceHex(toHex(word, { size: 32 }), 4, 24))

export async function getMarketKycHooks(
  client: PublicClient,
  market: Address,
  hooksFactory: Address,
): Promise<KycHooksTarget> {
  const config = await client.readContract({
    address: market,
    abi: marketHooksAbi,
    functionName: "hooks",
  })
  return {
    hooksFactory,
    hooks: getAddress(decodeHooksConfig(config).hooksAddress),
  }
}

// A retry can run long after deployment. Removing the borrower affects every
// market on the hooks, so only automate it while the original setup still holds.
export async function readNewKycBorrowerAccess(
  client: PublicClient,
  factory: Address,
  hooksFactory: Address,
  market: Address,
  policies: readonly SelectedKycPolicy[],
) {
  const { hooks } = await getMarketKycHooks(client, market, hooksFactory)
  const instance = {
    address: hooks,
    abi: typechain.IOpenTermHooks__factory.abi,
  }
  const [borrower, pull, push, markets, authorized] = await client.multicall({
    allowFailure: false,
    contracts: [
      { ...instance, functionName: "borrower" },
      { ...instance, functionName: "getPullProviders" },
      { ...instance, functionName: "getPushProviders" },
      {
        address: hooksFactory,
        abi: typechain.HooksFactory__factory.abi,
        functionName: "getMarketsForHooksInstance",
        args: [hooks],
      },
      {
        ...kycContract(factory),
        functionName: "isHooksAuthorized",
        args: [hooks],
      },
    ],
  })
  const selected = new Set(policies.map(({ address }) => getAddress(address)))
  if (
    !authorized ||
    markets.length !== 1 ||
    !isAddressEqual(markets[0], market) ||
    !pull.length ||
    pull.length !== selected.size ||
    !pull.every((word) => selected.has(providerAddress(word))) ||
    !push.every((word) => isAddressEqual(providerAddress(word), borrower))
  ) {
    throw new KycCheckError("policyUnavailable")
  }
  return { hooks, borrower, attached: push.length > 0 }
}

export async function readKycMarketAuthorization(
  client: PublicClient,
  factory: Address,
  { hooks, hooksFactory }: KycHooksTarget,
  reserveNext: boolean,
) {
  const kyc = kycContract(factory)
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const instance = {
    address: hooks,
    abi: typechain.IOpenTermHooks__factory.abi,
  } as const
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
      args: [providerAddress(word)] as const,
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
        abi: typechain.HooksFactory__factory.abi,
        functionName: "getMarketsForHooksInstanceCount",
        args: [hooks],
      },
      { ...kyc, functionName: "getHooksAuthorization", args: [hooks] },
    ],
  })
  const slots = await readKycSlots(
    client,
    factory,
    borrower,
    hooksFactory,
    blockNumber,
  )
  const target = Number(count) + Number(reserveNext)
  const slotsNeeded = Math.max(0, target - record.approvedMarketCount)
  const reclaim = await readKycReclaim(
    client,
    factory,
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

export function buildAuthorizeHooksTx(
  factory: Address,
  hooksFactory: Address,
  hooks: Address,
  target: number,
  claims: readonly KycClosedMarketClaim[] = [],
): { to: Address; data: Hex } {
  return {
    to: factory,
    data: claims.length
      ? encodeFunctionData({
          abi: kycRoleProviderFactoryAbi,
          functionName: "authorizeHooks",
          args: [hooksFactory, hooks, target, claims],
        })
      : encodeFunctionData({
          abi: kycRoleProviderFactoryAbi,
          functionName: "authorizeHooks",
          args: [hooksFactory, hooks, target],
        }),
  }
}

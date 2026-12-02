import {
  decodeHooksConfig,
  typechain,
  kycRoleProviderFactoryAbi,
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

export async function readKycCapacity(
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
    available: Math.max(0, allowance - used),
    factoryApproved,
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
        abi: typechain.HooksFactory__factory.abi,
        functionName: "getMarketsForHooksInstanceCount",
        args: [hooks],
      },
      { ...kyc, functionName: "getHooksAuthorization", args: [hooks] },
    ],
  })
  const capacity = await readKycCapacity(
    client,
    factory,
    borrower,
    hooksFactory,
    blockNumber,
  )
  const target = Number(count) + Number(reserveNext)
  const slotsNeeded = Math.max(0, target - record.approvedMarketCount)
  const covered =
    slotsNeeded === 0 &&
    record.approvedMarketCount > record.reclaimedMarketCount
  const canAuthorize =
    slotsNeeded > 0 &&
    slotsNeeded <= capacity.available &&
    target <= 0xffffffff &&
    capacity.factoryApproved &&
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
    onlyKycPullProviders: official.every(Boolean),
    ...capacity,
  }
}

export function buildAuthorizeHooksTx(
  factory: Address,
  hooksFactory: Address,
  hooks: Address,
  target: number,
): { to: Address; data: Hex } {
  return {
    to: factory,
    data: encodeFunctionData({
      abi: kycRoleProviderFactoryAbi,
      functionName: "authorizeHooks",
      args: [hooksFactory, hooks, target],
    }),
  }
}

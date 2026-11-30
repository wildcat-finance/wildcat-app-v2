import {
  decodeHooksConfig,
  getDeploymentAddress,
  hooksFactoryV2_5Abi as hooksFactoryAbi,
  iOpenTermHooksAbi,
  kycRoleProviderFactoryAbi,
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

export async function readKycCapacity(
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
  return { available: Math.max(0, allowance - used), factoryApproved }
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
  const capacity = await readKycCapacity(
    client,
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

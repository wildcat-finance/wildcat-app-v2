import {
  decodeHooksConfig,
  getDeploymentAddress,
  hooksFactoryV2_5Abi as hooksFactoryAbi,
  iOpenTermHooksAbi,
  kycRoleProviderFactoryAbi,
  prepareAuthorizeKycHooks,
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
  return {
    allowance,
    used,
    available: Math.max(0, allowance - used),
    factoryApproved,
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

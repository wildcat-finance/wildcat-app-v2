/* eslint-disable no-bitwise */
import {
  KycBanks,
  KycMasks,
  kycRegistryAbi,
  kycRoleProviderFactoryAbi,
} from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"

// About 100 wallets per RPC, pinned to one block even when viem splits the list.
// Failed reads stay unknown. Editors independently refresh the selected wallet.
export async function readAllowances(
  client: PublicClient,
  factory: Address,
  addresses: readonly Address[],
) {
  const contract = { address: factory, abi: kycRoleProviderFactoryAbi } as const
  const results = await client.multicall({
    blockNumber: await client.getBlockNumber({ cacheTime: 0 }),
    batchSize: 7200,
    allowFailure: true,
    contracts: addresses.flatMap((address) => [
      {
        ...contract,
        functionName: "borrowerAllowance",
        args: [address],
      } as const,
      { ...contract, functionName: "usedSlots", args: [address] } as const,
    ]),
  })
  return addresses.map((_, i) => {
    const allowance = results[i * 2].result
    const used = results[i * 2 + 1].result
    return allowance === undefined || used === undefined
      ? null
      : { allowance, used, available: Math.max(0, allowance - used) }
  })
}

export async function readCoreFlags(
  client: PublicClient,
  registry: Address,
  addresses: readonly Address[],
) {
  const contract = { address: registry, abi: kycRegistryAbi } as const
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 })
  const results = await client.multicall({
    blockNumber,
    batchSize: 13600,
    allowFailure: true,
    contracts: addresses.flatMap((address) => [
      {
        ...contract,
        functionName: "getFlags",
        args: [address, KycBanks.core],
      } as const,
      {
        ...contract,
        functionName: "getExpiringMask",
        args: [address, KycBanks.core],
      } as const,
    ]),
  })
  const banks = addresses.map((_, i) => {
    const flags = results[i * 2].result
    const expiring = results[i * 2 + 1].result
    return flags === undefined || expiring === undefined
      ? null
      : { flags, expiring: flags & expiring }
  })

  // Raw bits can outlive their expiry. Ask the registry about timed
  // verification grants at the same block, without extra calls for the rest.
  const timed = banks.flatMap((entry, i) =>
    entry && entry.expiring & KycMasks.verified ? [addresses[i]] : [],
  )
  const checks = timed.length
    ? await client.multicall({
        blockNumber,
        batchSize: 13600,
        allowFailure: true,
        contracts: timed.map(
          (address) =>
            ({
              ...contract,
              functionName: "meetsBank",
              args: [address, KycBanks.core, KycMasks.verified, 0n],
            }) as const,
        ),
      })
    : []
  const active = new Map(timed.map((address, i) => [address, checks[i].result]))
  return banks.map((entry, i) => {
    if (!entry) return null
    const verified =
      entry.expiring & KycMasks.verified
        ? active.get(addresses[i])
        : !!(entry.flags & KycMasks.verified)
    return { ...entry, verified }
  })
}

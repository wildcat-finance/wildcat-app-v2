import {
  type Market,
  type RoleProvider,
  typechain,
} from "@wildcatfi/wildcat-sdk"
import humanizeDuration from "humanize-duration"
import {
  type Address,
  getAddress,
  type PublicClient,
  sliceHex,
  toHex,
} from "viem"

import { hasActivePullRoleProvider } from "@/utils/marketCapabilities"

export const MAX_TTL = 0xffffffff

// V2 RoleProvider.sol packs TTL, address and the two array indices in one word.
export function decodeProvider(word: bigint): RoleProvider {
  const bytes = toHex(word, { size: 32 })
  const pullProviderIndex = Number(sliceHex(bytes, 24, 27))
  const pushProviderIndex = Number(sliceHex(bytes, 27, 30))
  return {
    providerAddress: getAddress(sliceHex(bytes, 4, 24)),
    timeToLive: Number(sliceHex(bytes, 0, 4)),
    pullProviderIndex,
    pushProviderIndex,
    isPullProvider: pullProviderIndex !== 0xffffff,
    isPushProvider: pushProviderIndex !== 0xffffff,
    isApproved: true,
  }
}

export async function readPolicyProviders(
  client: PublicClient,
  hooks: Address,
) {
  const instance = {
    address: hooks,
    abi: typechain.IOpenTermHooks__factory.abi,
  }
  const [pull, push] = await client.multicall({
    allowFailure: false,
    contracts: [
      { ...instance, functionName: "getPullProviders" },
      { ...instance, functionName: "getPushProviders" },
    ],
  })
  return [...pull, ...push].map(decodeProvider)
}

export function isBorrowerGrant(provider: RoleProvider, borrower: string) {
  return (
    provider.isApproved &&
    !hasActivePullRoleProvider([provider]) &&
    provider.providerAddress.toLowerCase() === borrower.toLowerCase()
  )
}

// Indexed data can contain the signed representation of the max uint32.
export const isMaxLifetime = (seconds: number) =>
  seconds === MAX_TTL || seconds === -1

export function credentialLifetime(seconds: number, pull: boolean) {
  if (isMaxLifetime(seconds)) return "Protocol maximum"
  if (!seconds) return pull ? "Checked on use" : "Grant timestamp only"
  return humanizeDuration(seconds * 1000, {
    largest: 2,
    round: true,
    units: ["y", "d", "h", "m", "s"],
  })
}

export function requiresDepositCredential({
  hooksConfig,
}: Pick<Market, "hooksConfig">) {
  if (!hooksConfig) return undefined
  return hooksConfig.flags.useOnDeposit && hooksConfig.depositRequiresAccess
}

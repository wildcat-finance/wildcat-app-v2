import {
  getDeploymentAddress,
  hasDeploymentAddress,
  isSupportedChainId,
  type Market,
  MarketVersion,
  type RoleProvider,
} from "@wildcatfi/wildcat-sdk"
import { constants } from "ethers"

// The hooks contract stores "this provider holds no slot in the pull list" as
// the maximum uint24. The on-chain lens surfaces that raw value; the subgraph
// reports the same absence as -1. Both mean "not a pull provider".
const NULL_PROVIDER_INDEX = 2 ** 24 - 1

// The subgraph can report isPullProvider=true for the borrower's push-only
// entry. Its pull slot is authoritative in both the index and the live lens.
type PullProviderStatus = Pick<RoleProvider, "isApproved" | "pullProviderIndex">

const isActivePullProvider = ({
  isApproved,
  pullProviderIndex,
}: PullProviderStatus) =>
  isApproved &&
  pullProviderIndex >= 0 &&
  pullProviderIndex !== NULL_PROVIDER_INDEX

export const hasActivePullRoleProvider = (
  roleProviders: readonly PullProviderStatus[],
): boolean => roleProviders.some(isActivePullProvider)

export const isCheckedOnUseCredential = (credential?: {
  lastProvider?: Pick<
    RoleProvider,
    "timeToLive" | "providerAddress" | "isApproved" | "pullProviderIndex"
  >
}): boolean => {
  const provider = credential?.lastProvider
  return (
    !!provider &&
    provider.timeToLive === 0 &&
    provider.providerAddress !== constants.AddressZero &&
    hasActivePullRoleProvider([provider])
  )
}

/** The hooks data the market lens returns alongside every market. */
export type LensHooksInstanceData = {
  pullProviders?: readonly { pullProviderIndex: number }[]
}

/**
 * Whether a market's policy lets lenders onboard themselves, read from the
 * lens payload the dashboards already fetch.
 *
 * The lens builds this list from the policy's own pull list, so membership is
 * the answer and every entry counts as approved - the same assumption the SDK
 * makes in `HooksInstance.fromLensData`. The index is still checked, so a
 * contradictory entry cannot pass.
 *
 * `pushProviders` is deliberately not consulted: a provider that pulls is in
 * the pull list by construction, and scanning the push list would only add a
 * branch that no real payload can reach.
 */
export const isSelfOnboardLensMarket = (
  hooks: LensHooksInstanceData | undefined,
): boolean =>
  hasActivePullRoleProvider(
    (hooks?.pullProviders ?? []).map(({ pullProviderIndex }) => ({
      isApproved: true,
      pullProviderIndex,
    })),
  )

type KycMarketData = Pick<
  Market,
  "chainId" | "version" | "hooksConfig" | "hooksInstance"
>

export const getActivePullProviderAddresses = (
  market: Pick<Market, "hooksInstance">,
): string[] => [
  ...new Set(
    (market.hooksInstance?.roleProviders ?? [])
      .filter(isActivePullProvider)
      .map(({ providerAddress }) => providerAddress.toLowerCase()),
  ),
]

export const getOpenAccessProviderAddress = (chainId: number) =>
  isSupportedChainId(chainId) &&
  hasDeploymentAddress(chainId, "OpenAccessRoleProvider")
    ? getDeploymentAddress(chainId, "OpenAccessRoleProvider").toLowerCase()
    : undefined

export const hasKycCandidatePullProvider = (
  chainId: number,
  market: Pick<Market, "hooksInstance">,
): boolean => {
  if (
    !isSupportedChainId(chainId) ||
    !hasDeploymentAddress(chainId, "KYCRoleProviderFactory")
  )
    return false
  const openAccess = getOpenAccessProviderAddress(chainId)
  return getActivePullProviderAddresses(market).some(
    (provider) => provider !== openAccess,
  )
}

// A manual grant is a second route in. Lenders can still use the KYC flow,
// but the badge and filter require every approved provider to enforce it.
export const classifyMarketKyc = (
  market: KycMarketData,
  verifiedPolicies: ReadonlyMap<string, boolean | null>,
) => {
  const { hooksConfig } = market
  if (
    market.version !== MarketVersion.V2 ||
    !hasDeploymentAddress(market.chainId, "KYCRoleProviderFactory") ||
    !hooksConfig?.flags.useOnDeposit ||
    !hooksConfig.depositRequiresAccess
  ) {
    return { usesKyc: false, verifiedOnly: false }
  }

  const approved = (market.hooksInstance?.roleProviders ?? []).filter(
    (provider) => provider.isApproved,
  )
  const pull = approved.filter(isActivePullProvider)
  const usesKyc =
    pull.length > 0 &&
    pull.every(
      ({ providerAddress }) =>
        verifiedPolicies.get(providerAddress.toLowerCase()) === true,
    )
  return { usesKyc, verifiedOnly: usesKyc && pull.length === approved.length }
}

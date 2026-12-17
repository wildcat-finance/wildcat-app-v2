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

/**
 * Whether a policy has a role provider lenders can pull a credential from - the
 * open access role provider attached at deployment. That is what makes a policy
 * lender self-onboarding; without it every credential has to be granted by the
 * borrower, which is a manually operated allowlist.
 *
 * Keyed on `pullProviderIndex`, never on the `isPullProvider` boolean. The hooks
 * constructor registers the borrower as a push-only provider on every policy,
 * and the subgraph reports that entry with `isPullProvider: true` next to
 * `pullProviderIndex: -1`. Trusting the boolean made every policy - including
 * freshly deployed borrower operated allowlists - read back as self-onboarding.
 *
 * Counting providers is wrong for the same reason: whether the borrower entry is
 * enumerated depends on the data source, and revoked providers stay in the list
 * with `isApproved: false`.
 */
export const hasActivePullRoleProvider = (
  roleProviders: readonly Pick<
    RoleProvider,
    "isApproved" | "pullProviderIndex"
  >[],
): boolean =>
  roleProviders.some(
    ({ isApproved, pullProviderIndex }) =>
      isApproved &&
      pullProviderIndex >= 0 &&
      pullProviderIndex !== NULL_PROVIDER_INDEX,
  )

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
      .filter((provider) => hasActivePullRoleProvider([provider]))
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

export const isKycMarket = (
  market: KycMarketData,
  verifiedPolicies: ReadonlyMap<string, boolean | null>,
) => {
  if (
    !hasDeploymentAddress(market.chainId, "KYCRoleProviderFactory") ||
    market.version !== MarketVersion.V2
  ) {
    return false
  }

  const { hooksConfig } = market
  if (!hooksConfig?.flags.useOnDeposit || !hooksConfig.depositRequiresAccess) {
    return false
  }

  const addresses = getActivePullProviderAddresses(market)

  return (
    addresses.length > 0 &&
    addresses.every((address) => verifiedPolicies.get(address) === true)
  )
}

export const isVerifiedOnlyMarket = (
  market: KycMarketData,
  verifiedPolicies: ReadonlyMap<string, boolean | null>,
) => {
  if (!isKycMarket(market, verifiedPolicies)) return false
  const addresses = getActivePullProviderAddresses(market)
  return (market.hooksInstance?.roleProviders ?? []).every(
    ({ isApproved, providerAddress }) =>
      !isApproved || addresses.includes(providerAddress.toLowerCase()),
  )
}

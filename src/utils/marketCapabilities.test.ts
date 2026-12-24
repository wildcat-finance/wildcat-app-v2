import {
  Market,
  MarketVersion,
  RoleProvider,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"

import {
  classifyMarketKyc,
  hasActivePullRoleProvider,
} from "./marketCapabilities"

/**
 * Fixtures are copied verbatim from the Sepolia subgraph. `borrowerFromSubgraph`
 * is the sole provider of policy 0x4b320698991271bb89b2afa1662c12412d7acda6,
 * which was deployed with `existingProviders: []` - a borrower operated
 * allowlist - yet read back as lender self-onboarding on every screen.
 *
 * Note `isPullProvider: true` next to `pullProviderIndex: -1`. The hooks
 * constructor registers the borrower as a push-only provider on every policy;
 * the subgraph's boolean is wrong for that entry, the index is not. Do not
 * "simplify" this fixture to `isPullProvider: false` - that is the assumption
 * that hid the bug.
 */
const borrowerFromSubgraph: RoleProvider = {
  providerAddress: "0x5f55005b15b9e00ec52528fe672eb30f450151f5",
  isPullProvider: true,
  isPushProvider: true,
  isApproved: true,
  pullProviderIndex: -1,
  pushProviderIndex: 0,
  timeToLive: -1,
}

/** The same borrower entry as the on-chain lens reports it: the "no pull slot"
 *  sentinel is the raw max uint24 instead of -1. */
const borrowerFromLens: RoleProvider = {
  ...borrowerFromSubgraph,
  pullProviderIndex: 2 ** 24 - 1,
}

/** OpenAccessRoleProvider on a genuinely self-onboarding policy. */
const openAccessFromSubgraph: RoleProvider = {
  providerAddress: "0x9acde253f7a51456c48604185c0cea4fc9e58e3a",
  isPullProvider: true,
  isPushProvider: false,
  isApproved: true,
  pullProviderIndex: 0,
  pushProviderIndex: 2 ** 24 - 1,
  timeToLive: 7_776_000,
}

describe("hasActivePullRoleProvider", () => {
  it("reports no pull provider for a borrower operated allowlist", () => {
    expect(hasActivePullRoleProvider([borrowerFromSubgraph])).toBe(false)
  })

  it("reads the same policy from lens data identically", () => {
    expect(hasActivePullRoleProvider([borrowerFromLens])).toBe(false)
  })

  it("reports a pull provider for a self-onboarding policy", () => {
    expect(
      hasActivePullRoleProvider([borrowerFromSubgraph, openAccessFromSubgraph]),
    ).toBe(true)
    expect(hasActivePullRoleProvider([openAccessFromSubgraph])).toBe(true)
  })

  it("ignores a revoked pull provider", () => {
    expect(
      hasActivePullRoleProvider([
        borrowerFromSubgraph,
        { ...openAccessFromSubgraph, isApproved: false },
      ]),
    ).toBe(false)
  })

  it("reports no pull provider when a policy has none at all (V1)", () => {
    expect(hasActivePullRoleProvider([])).toBe(false)
  })

  it("does not key on the isPullProvider boolean", () => {
    // Guards the actual regression: on this exact data the boolean claims the
    // borrower entry is a pull provider, which classified every policy as
    // self-onboarding.
    expect(borrowerFromSubgraph.isPullProvider).toBe(true)
    expect(hasActivePullRoleProvider([borrowerFromSubgraph])).toBe(false)
  })

  it("does not key on the number of providers", () => {
    // One provider does not mean manual and two do not mean self-onboarding:
    // whether the borrower entry is enumerated depends on the data source.
    expect(hasActivePullRoleProvider([openAccessFromSubgraph])).toBe(true)
    expect(hasActivePullRoleProvider([borrowerFromSubgraph])).toBe(false)
  })
})

describe("classifyMarketKyc", () => {
  const kyc = {
    ...openAccessFromSubgraph,
    providerAddress: "0x7ac8928a8584AA34FE3376DCfB9DA640c5A15187",
    timeToLive: 0,
  }
  const policies = new Map([[kyc.providerAddress.toLowerCase(), true]])
  const market = (
    roleProviders: RoleProvider[],
    depositRequiresAccess = true,
  ) =>
    ({
      chainId: SupportedChainId.Sepolia,
      version: MarketVersion.V2,
      hooksConfig: { flags: { useOnDeposit: true }, depositRequiresAccess },
      hooksInstance: { roleProviders },
    }) as unknown as Market

  it.each([borrowerFromSubgraph, borrowerFromLens])(
    "keeps the KYC prompt but withholds the badge until removal (pull index $pullProviderIndex)",
    (borrower) => {
      expect(classifyMarketKyc(market([kyc, borrower]), policies)).toEqual({
        usesKyc: true,
        verifiedOnly: false,
      })
      const revoked = { ...borrower, isApproved: false }
      expect(classifyMarketKyc(market([kyc, revoked]), policies)).toEqual({
        usesKyc: true,
        verifiedOnly: true,
      })
    },
  )

  it("requires every active deposit route to enforce verification", () => {
    const other = { ...openAccessFromSubgraph, pullProviderIndex: 1 }
    const mixed = market([kyc, other])
    const address = other.providerAddress
    expect(
      classifyMarketKyc(mixed, new Map([...policies, [address, true]])),
    ).toEqual({
      usesKyc: true,
      verifiedOnly: true,
    })
    ;[false, null].forEach((result) => {
      expect(
        classifyMarketKyc(mixed, new Map([...policies, [address, result]])),
      ).toEqual({
        usesKyc: false,
        verifiedOnly: false,
      })
    })
    expect(classifyMarketKyc(mixed, policies).verifiedOnly).toBe(false)
    expect(classifyMarketKyc(market([kyc], false), policies).verifiedOnly).toBe(
      false,
    )
    expect(
      classifyMarketKyc(market([borrowerFromLens]), policies).verifiedOnly,
    ).toBe(false)
  })
})

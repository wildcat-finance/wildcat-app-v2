import {
  getDeploymentAddress,
  HooksKind,
  type RoleProvider,
  MarketOnboardingMode,
  SupportedChainId,
} from "@wildcatfi/wildcat-sdk"

import {
  acceptsKycForDeposit,
  acceptsKycForWithdrawal,
  getPolicyAccessControl,
  getEffectiveMarketAccess,
  getFixedTermHooksConfig,
  getMarketPolicyAddress,
  getMarketKycPolicyAddresses,
  isVerifiedOnlyDepositMarket,
  hasActiveLenderOnboardingRoleProvider,
  hasActivePullRoleProvider,
  hasBorrowerAccessPath,
  isCheckedOnUseCredential,
  isFixedTermMarket,
  isHooksManagedMarket,
  isSelfOnboardMarketAccount,
} from "./marketCapabilities"

describe("marketCapabilities", () => {
  it("counts distinct active KYC v2 policies only where a credential gates access", () => {
    const chainId = SupportedChainId.Sepolia
    const makeProvider = (
      providerAddress: string,
      index: number,
    ): RoleProvider => ({
      kind: "kyc-policy",
      providerAddress,
      timeToLive: 0,
      isApproved: true,
      isPullProvider: true,
      isPushProvider: false,
      pullProviderIndex: index,
      pushProviderIndex: -1,
    })
    const first = makeProvider("0x0000000000000000000000000000000000000001", 0)
    const second = makeProvider("0x0000000000000000000000000000000000000002", 1)
    const market = {
      chainId,
      hooksConfig: {
        kind: HooksKind.FixedTerm,
        depositRequiresAccess: true,
        flags: { useOnDeposit: true },
      },
      roleProviders: [
        first,
        second,
        first,
        { ...first, isApproved: false },
        { ...second, pullProviderIndex: -1 },
      ],
    }
    expect(getMarketKycPolicyAddresses(market)).toEqual([
      first.providerAddress,
      second.providerAddress,
    ])
    const verified = new Set([
      first.providerAddress.toLowerCase(),
      second.providerAddress.toLowerCase(),
    ])
    expect(isVerifiedOnlyDepositMarket(market, verified)).toBe(true)
    expect(
      isVerifiedOnlyDepositMarket(
        market,
        new Set([first.providerAddress.toLowerCase()]),
      ),
    ).toBe(false)
    expect(
      isVerifiedOnlyDepositMarket(
        {
          ...market,
          roleProviders: [
            first,
            {
              ...second,
              kind: "access-list",
              isPushProvider: true,
              pullProviderIndex: -1,
            },
          ],
        },
        verified,
      ),
    ).toBe(false)
    expect(
      getMarketKycPolicyAddresses({
        ...market,
        roleProviders: [second, first],
      }),
    ).toEqual([first.providerAddress, second.providerAddress])
    expect(hasActiveLenderOnboardingRoleProvider([first, second])).toBe(false)
    expect(getPolicyAccessControl([first, second])).toBe("existingKycPolicies")

    const open = {
      ...market,
      hooksConfig: { ...market.hooksConfig, depositRequiresAccess: false },
    }
    expect(getMarketKycPolicyAddresses(open)).toEqual([])
    expect(isVerifiedOnlyDepositMarket(open, verified)).toBe(false)
    expect(
      getMarketKycPolicyAddresses({
        ...open,
        hooksConfig: {
          ...open.hooksConfig,
          queueWithdrawalRequiresAccess: true,
          flags: { useOnQueueWithdrawal: true },
        },
      }),
    ).toEqual([first.providerAddress, second.providerAddress])
    expect(
      getMarketKycPolicyAddresses({
        ...market,
        roleProviders: [
          { ...first, isApproved: false },
          { ...second, pullProviderIndex: 2 ** 24 - 1 },
          { ...first, kind: "kyc" },
        ],
      }),
    ).toEqual([])
    expect(
      getMarketKycPolicyAddresses({
        ...market,
        roleProviders: [
          first,
          {
            ...second,
            kind: "unknown",
            providerAddress: getDeploymentAddress(
              chainId,
              "OpenAccessRoleProvider",
            ),
          },
        ],
      }),
    ).toEqual([])
  })

  it("classifies self-onboarding from active pull-provider metadata", () => {
    const borrowerPushProvider = {
      isApproved: true,
      // This is how the legacy subgraph actually reports the borrower-only
      // provider: the boolean is wrong, but the missing index is reliable.
      isPullProvider: true,
      pullProviderIndex: -1,
    }
    const removedPullProvider = {
      isApproved: false,
      isPullProvider: true,
      pullProviderIndex: 0,
    }
    const activePullProvider = {
      isApproved: true,
      isPullProvider: true,
      pullProviderIndex: 0,
    }

    expect(hasActivePullRoleProvider([borrowerPushProvider])).toBe(false)
    expect(
      hasActivePullRoleProvider([borrowerPushProvider, removedPullProvider]),
    ).toBe(false)
    expect(
      hasActivePullRoleProvider([borrowerPushProvider, activePullProvider]),
    ).toBe(true)
    expect(hasActiveLenderOnboardingRoleProvider([activePullProvider])).toBe(
      true,
    )
    expect(
      hasActiveLenderOnboardingRoleProvider([
        { ...activePullProvider, kind: "access-list" },
      ]),
    ).toBe(false)
    expect(
      hasActivePullRoleProvider([
        {
          ...borrowerPushProvider,
          pullProviderIndex: 2 ** 24 - 1,
        },
      ]),
    ).toBe(false)
  })

  it("prefers hooks policy addresses when present", () => {
    const market = {
      controller: "0xcontroller",
      hooksConfig: {
        kind: HooksKind.OpenTerm,
        hooksAddress: "0xhooks",
      },
    }

    expect(isHooksManagedMarket(market)).toBe(true)
    expect(getMarketPolicyAddress(market)).toBe("0xhooks")
  })

  it("falls back to controller policy addresses for legacy markets", () => {
    const market = {
      controller: "0xcontroller",
      hooksConfig: undefined,
    }

    expect(isHooksManagedMarket(market)).toBe(false)
    expect(getMarketPolicyAddress(market)).toBe("0xcontroller")
  })

  it.each([
    {
      label: "open-term market",
      hooksConfig: {
        kind: HooksKind.OpenTerm,
        hooksAddress: "0xhooks",
      },
      marketKind: "standard",
      expected: false,
    },
    {
      label: "fixed-term market",
      hooksConfig: {
        kind: HooksKind.FixedTerm,
        hooksAddress: "0xhooks",
        fixedTermEndTime: 12345,
      },
      marketKind: "standard",
      expected: true,
    },
    {
      label: "periodic RCF market",
      hooksConfig: {
        kind: HooksKind.PeriodicTerm,
        hooksAddress: "0xhooks",
      },
      marketKind: "revolving",
      expected: false,
    },
  ])(
    "classifies $label from its hooks config",
    ({ hooksConfig, marketKind, expected }) => {
      const market = {
        controller: undefined,
        hooksConfig,
        marketKind,
      }

      expect(isFixedTermMarket(market)).toBe(expected)
      expect(getFixedTermHooksConfig(market)).toBe(
        expected ? hooksConfig : undefined,
      )
    },
  )

  it("uses stable market policy rather than lender-specific deposit availability", () => {
    const account = {
      market: {
        controller: undefined,
        onboardingMode: MarketOnboardingMode.Self,
        hooksConfig: {
          kind: HooksKind.OpenTerm,
          hooksAddress: "0xhooks",
        },
      },
    }

    expect(isSelfOnboardMarketAccount(account)).toBe(true)

    const deniedLender = {
      ...account,
      depositAvailability: "RequiresAccess",
    }
    expect(isSelfOnboardMarketAccount(deniedLender)).toBe(true)
  })

  it("does not trust a bad subgraph pull-provider boolean", () => {
    expect(
      isSelfOnboardMarketAccount({
        market: {
          onboardingMode: MarketOnboardingMode.Self,
          hooksConfig: {
            kind: HooksKind.OpenTerm,
            depositRequiresAccess: true,
            flags: { useOnDeposit: true },
          },
          roleProviders: [
            {
              isApproved: true,
              pullProviderIndex: -1,
            },
          ],
        },
      }),
    ).toBe(false)
  })

  it("keeps active access-list pull providers under borrower approval", () => {
    expect(
      isSelfOnboardMarketAccount({
        market: {
          onboardingMode: MarketOnboardingMode.Self,
          hooksConfig: {
            kind: HooksKind.PeriodicTerm,
            depositRequiresAccess: true,
            flags: { useOnDeposit: true },
          },
          roleProviders: [
            {
              kind: "access-list",
              isApproved: true,
              pullProviderIndex: 0,
            },
          ],
        },
      }),
    ).toBe(false)
  })

  it("does not treat borrower-approval or unknown markets as self-onboard", () => {
    const account = {
      market: {
        controller: "0xcontroller",
        onboardingMode: MarketOnboardingMode.Managed,
        hooksConfig: undefined,
      },
    }

    expect(isSelfOnboardMarketAccount(account)).toBe(false)
    expect(
      isSelfOnboardMarketAccount({
        market: {
          ...account.market,
          onboardingMode: undefined,
        },
      }),
    ).toBe(false)
  })

  it("reports credential-gated actions as open with the open-access provider", () => {
    const openAccessProvider = getDeploymentAddress(
      SupportedChainId.Sepolia,
      "OpenAccessRoleProvider",
    )

    expect(
      getEffectiveMarketAccess({
        chainId: SupportedChainId.Sepolia,
        hooksConfig: {
          kind: HooksKind.OpenTerm,
          depositRequiresAccess: true,
          flags: { useOnQueueWithdrawal: true },
        },
        roleProviders: [
          {
            providerAddress: openAccessProvider,
            isApproved: true,
            pullProviderIndex: 0,
          },
        ],
      }),
    ).toEqual({ depositAccess: "open", withdrawalAccess: "open" })
  })

  it("keeps borrower-configured access requirements restricted", () => {
    expect(
      getEffectiveMarketAccess({
        chainId: SupportedChainId.Sepolia,
        hooksConfig: {
          kind: HooksKind.OpenTerm,
          depositRequiresAccess: true,
          queueWithdrawalRequiresAccess: true,
          flags: { useOnQueueWithdrawal: true },
        },
        roleProviders: [
          {
            providerAddress: "0x0000000000000000000000000000000000000001",
            isApproved: true,
            pullProviderIndex: -1,
          },
        ],
      }),
    ).toEqual({ depositAccess: "restricted", withdrawalAccess: "restricted" })
  })

  it("does not treat an arbitrary pull provider as open access", () => {
    expect(
      getEffectiveMarketAccess({
        chainId: SupportedChainId.Sepolia,
        hooksConfig: {
          kind: HooksKind.OpenTerm,
          depositRequiresAccess: true,
          queueWithdrawalRequiresAccess: true,
          flags: { useOnQueueWithdrawal: true },
        },
        roleProviders: [
          {
            providerAddress: "0x0000000000000000000000000000000000000001",
            isApproved: true,
            pullProviderIndex: 0,
          },
        ],
      }),
    ).toEqual({ depositAccess: "restricted", withdrawalAccess: "restricted" })
  })

  it("reports actions as open when their credential checks are disabled", () => {
    expect(
      getEffectiveMarketAccess({
        chainId: SupportedChainId.Sepolia,
        hooksConfig: {
          kind: HooksKind.OpenTerm,
          depositRequiresAccess: false,
          flags: { useOnQueueWithdrawal: false },
        },
      }),
    ).toEqual({ depositAccess: "open", withdrawalAccess: "open" })
  })

  it("keeps legacy markets restricted without hooks metadata", () => {
    expect(
      getEffectiveMarketAccess({ chainId: SupportedChainId.Sepolia }),
    ).toEqual({ depositAccess: "restricted", withdrawalAccess: "restricted" })
  })
})

it("applies KYC guidance only to gated actions with an active KYC provider", () => {
  const kyc = { kind: "kyc" as const, isApproved: true, pullProviderIndex: 0 }
  const market = {
    roleProviders: [kyc],
    hooksConfig: {
      kind: HooksKind.FixedTerm,
      flags: { useOnDeposit: true, useOnQueueWithdrawal: true },
      depositRequiresAccess: true,
      queueWithdrawalRequiresAccess: false,
    },
  }
  expect(acceptsKycForDeposit(market)).toBe(true)
  expect(acceptsKycForWithdrawal(market)).toBe(false)
  expect(
    acceptsKycForWithdrawal({
      ...market,
      hooksConfig: {
        ...market.hooksConfig,
        queueWithdrawalRequiresAccess: true,
      },
    }),
  ).toBe(true)
  expect(
    acceptsKycForDeposit({
      ...market,
      hooksConfig: { ...market.hooksConfig, depositRequiresAccess: false },
    }),
  ).toBe(false)
  expect(
    acceptsKycForDeposit({
      ...market,
      roleProviders: [{ ...kyc, isApproved: false }],
    }),
  ).toBe(false)
  expect(getPolicyAccessControl([kyc])).toBe("sharedKyc")
  expect(
    getPolicyAccessControl([kyc, { isApproved: true, pullProviderIndex: 1 }]),
  ).toBe("defaultPullProvider")
})

const borrower = "0x1111111111111111111111111111111111111111"
const accessList = {
  providerAddress: "0x2222222222222222222222222222222222222222",
  administrator: borrower,
  kind: "access-list",
  timeToLive: 0,
  isApproved: true,
  isPullProvider: true,
  isPushProvider: false,
  pullProviderIndex: 0,
  pushProviderIndex: -1,
} satisfies RoleProvider

it("uses an attached borrower-managed allowlist even when the live lens omits its kind", () => {
  const market = {
    borrower,
    roleProviders: [{ ...accessList, kind: "unknown" as const }],
  }
  expect(hasBorrowerAccessPath(market, [accessList])).toBe(true)
  expect(
    hasBorrowerAccessPath({ ...market, roleProviders: [] }, [accessList]),
  ).toBe(false)
  expect(
    hasBorrowerAccessPath({
      borrower,
      roleProviders: [
        { ...accessList, administrator: accessList.providerAddress },
      ],
    }),
  ).toBe(false)
  expect(
    hasBorrowerAccessPath({
      borrower,
      roleProviders: [{ ...accessList, kind: "kyc" }],
    }),
  ).toBe(false)
})
it("only describes attached zero-lifetime pull credentials as checked on use", () => {
  const check = (overrides: Partial<RoleProvider>) =>
    isCheckedOnUseCredential({
      lastApprovalTimestamp: 1,
      isBlockedFromDeposits: false,
      canRefresh: true,
      lastProvider: { ...accessList, ...overrides },
    })
  expect(check({})).toBe(true)
  expect(check({ timeToLive: 60 })).toBe(false)
  expect(check({ isApproved: false })).toBe(false)
  expect(check({ pullProviderIndex: 0xffffff })).toBe(false)
  expect(check({ pullProviderIndex: -1 })).toBe(false)
  expect(
    check({ providerAddress: "0x0000000000000000000000000000000000000000" }),
  ).toBe(false)
})

import { SupportedChainId } from "@wildcatfi/wildcat-sdk"

import { getMaxFixedTermDays } from "@/config/market-duration"
import {
  pickerDateToUtcMaturity,
  utcTodayAsPickerDate,
} from "@/utils/formatters"

import { getRepaymentTermIssues } from "./repaymentTerms"
import {
  createMarketValidationSchema,
  getPeriodicTermIssues,
} from "./validationSchema"

const schema = createMarketValidationSchema(
  getMaxFixedTermDays(SupportedChainId.Mainnet),
)

const baseData = {
  implementationType: "standard" as const,
  marketName: "Test Market",
  mla: "noMLA",
  accessControl: "manualApproval",
  marketType: "standard",
  asset: "0x0000000000000000000000000000000000000001",
  namePrefix: "WLD",
  symbolPrefix: "WLD",
  maxTotalSupply: 1_000_000,
  annualInterestBips: 500,
  delinquencyFeeBips: 100,
  reserveRatioBips: 1_000,
  minimumDeposit: 1,
  delinquencyGracePeriod: 24,
  withdrawalBatchDuration: 24,
  policy: "createNewPolicy",
  policyName: "Test Policy",
  fixedTermEndTime: undefined,
  allowClosureBeforeTerm: false,
  allowTermReduction: false,
  disableTransfers: false,
  transferRequiresAccess: false,
  depositRequiresAccess: true,
  withdrawalRequiresAccess: false,
  deployWrapper: false,
}

describe("create market validation schema", () => {
  it("requires at least one policy and credential-gated deposits for a new KYC market", () => {
    const values = {
      ...baseData,
      accessControl: "kycPolicies",
      kycPolicies: [{ address: baseData.asset, name: "Verified" }],
    }
    expect(schema.safeParse(values).success).toBe(true)
    expect(schema.safeParse({ ...values, kycPolicies: [] }).success).toBe(false)
    expect(
      schema.safeParse({ ...values, depositRequiresAccess: false }).success,
    ).toBe(false)
    expect(
      schema.safeParse({ ...baseData, depositRequiresAccess: false }).success,
    ).toBe(true)
  })
  it.each([
    [SupportedChainId.Sepolia, undefined, 730],
    [SupportedChainId.PlasmaTestnet, undefined, 730],
    [SupportedChainId.PlasmaMainnet, undefined, 730],
    [SupportedChainId.Mainnet, undefined, 365],
    [
      SupportedChainId.Mainnet,
      "0x7e49CabA6FB53CDc70CD98829731A2b8d76dfc36",
      365,
    ],
    [
      SupportedChainId.Mainnet,
      "0x731c775385d0efb2caC61074Ba2d885D343A09cD",
      730,
    ],
  ] as const)(
    "accepts the last fixed-term day on chain %i for template %s and rejects the next",
    (chainId, template, days) => {
      const market = { ...baseData, marketType: "fixedTerm" }
      const limit = pickerDateToUtcMaturity(
        utcTodayAsPickerDate().add(days, "days"),
      )
      const validation = createMarketValidationSchema(
        getMaxFixedTermDays(chainId, template),
      )
      expect(
        validation.safeParse({ ...market, fixedTermEndTime: limit }).success,
      ).toBe(true)
      expect(
        validation.safeParse({ ...market, fixedTermEndTime: limit + 86400 })
          .success,
      ).toBe(false)
    },
  )

  it("leaves policy bounds to the selected instance rather than overriding wider limits in the shared schema", () => {
    const values = {
      ...baseData,
      scheduleRepayment: true,
      repaymentDate: Math.floor(Date.now() / 1000) + 86400,
      repaymentPeriod: 91 * 86400,
    }
    expect(schema.safeParse(values).success).toBe(true)
    expect(getRepaymentTermIssues(values)).toHaveLength(1)
    expect(
      getRepaymentTermIssues(values, { maximumRepaymentPeriod: 91 * 86400 }),
    ).toEqual([])
  })
  it("revalidates a schedule that has expired before submission", () => {
    const repaymentDate = Math.floor(Date.now() / 1000) + 60
    const scheduled = {
      ...baseData,
      scheduleRepayment: true,
      repaymentDate,
      repaymentPeriod: 0,
    }
    expect(schema.safeParse(scheduled).success).toBe(true)
    const now = jest.spyOn(Date, "now").mockReturnValue(repaymentDate * 1000)
    expect(schema.safeParse(scheduled).error?.issues).toContainEqual(
      expect.objectContaining({ path: ["repaymentDate"] }),
    )
    now.mockRestore()
  })

  it("accepts standard markets without commitment fee", () => {
    const result = schema.safeParse(baseData)

    expect(result.success).toBe(true)
  })

  it("requires commitment fee for revolving markets", () => {
    const result = schema.safeParse({
      ...baseData,
      implementationType: "revolving" as const,
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(["commitmentFeePercent"])
    expect(result.error?.issues[0]?.message).toBe(
      "Commitment fee is required for revolving markets",
    )
  })

  it("enforces the SDK commitment fee bound", () => {
    const result = schema.safeParse({
      ...baseData,
      implementationType: "revolving" as const,
      commitmentFeePercent: 100.01,
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(["commitmentFeePercent"])
  })

  it("rejects restricted withdrawals when transfers remain open", () => {
    const result = schema.safeParse({
      ...baseData,
      withdrawalRequiresAccess: true,
      transferRequiresAccess: false,
      disableTransfers: false,
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        path: ["withdrawalRequiresAccess"],
        message:
          "Restricted withdrawals require restricted deposits and restricted or disabled transfers",
      }),
    )
  })

  it("rejects restricted withdrawals when deposits remain open", () => {
    const result = schema.safeParse({
      ...baseData,
      withdrawalRequiresAccess: true,
      depositRequiresAccess: false,
      transferRequiresAccess: true,
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        path: ["withdrawalRequiresAccess"],
        message:
          "Restricted withdrawals require restricted deposits and restricted or disabled transfers",
      }),
    )
  })

  it.each([
    { transferRequiresAccess: true, disableTransfers: false },
    { transferRequiresAccess: false, disableTransfers: true },
  ])(
    "accepts restricted withdrawals with closed transfer escape paths",
    ({ transferRequiresAccess, disableTransfers }) => {
      const result = schema.safeParse({
        ...baseData,
        withdrawalRequiresAccess: true,
        transferRequiresAccess,
        disableTransfers,
      })

      expect(result.success).toBe(true)
    },
  )

  it("rejects wrapper deployment when market transfers are disabled", () => {
    const result = schema.safeParse({
      ...baseData,
      disableTransfers: true,
      deployWrapper: true,
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        path: ["deployWrapper"],
        message:
          "A wrapper cannot be deployed when market transfers are disabled",
      }),
    )
  })
})

describe("periodic term validation", () => {
  const now = 1_700_000_000
  const validPeriodicTerms = {
    marketType: "periodicTerm",
    firstWithdrawalWindowStart: now,
    periodDuration: 360,
    withdrawalWindowDuration: 60,
  }

  beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(now * 1_000)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it("accepts the exact protocol minimums", () => {
    expect(getPeriodicTermIssues(validPeriodicTerms)).toEqual([])
  })

  it("rejects a withdrawal period below six minutes", () => {
    expect(
      getPeriodicTermIssues({
        ...validPeriodicTerms,
        periodDuration: 359,
      }),
    ).toContainEqual({
      path: "periodDuration",
      message: "Withdrawal period must be at least 6 minutes",
    })
  })

  it("rejects a withdrawal window below one minute", () => {
    expect(
      getPeriodicTermIssues({
        ...validPeriodicTerms,
        withdrawalWindowDuration: 59,
      }),
    ).toContainEqual({
      path: "withdrawalWindowDuration",
      message: "Withdrawal window must be at least 1 minute",
    })
  })

  it("accepts the exact maximum period and initial delay", () => {
    expect(
      getPeriodicTermIssues({
        ...validPeriodicTerms,
        firstWithdrawalWindowStart: now + 31_536_000,
        periodDuration: 31_536_000,
      }),
    ).toEqual([])
  })

  it("rejects values above the maximum period and initial delay", () => {
    expect(
      getPeriodicTermIssues({
        ...validPeriodicTerms,
        firstWithdrawalWindowStart: now + 31_536_001,
        periodDuration: 31_536_001,
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "firstWithdrawalWindowStart" }),
        expect.objectContaining({ path: "periodDuration" }),
      ]),
    )
  })

  it.each([360, 361])(
    "rejects a withdrawal window of %i seconds against a 360-second period",
    (withdrawalWindowDuration) => {
      expect(
        getPeriodicTermIssues({
          ...validPeriodicTerms,
          withdrawalWindowDuration,
        }),
      ).toContainEqual({
        path: "withdrawalWindowDuration",
        message: "Can't be longer than the period (6 minutes)",
      })
    },
  )

  it("compares values after display units have been normalized to seconds", () => {
    const oneDay = 24 * 60 * 60
    const twentyFiveHours = 25 * 60 * 60

    expect(
      getPeriodicTermIssues({
        ...validPeriodicTerms,
        periodDuration: oneDay,
        withdrawalWindowDuration: twentyFiveHours,
      }),
    ).toContainEqual(
      expect.objectContaining({ path: "withdrawalWindowDuration" }),
    )
  })

  it("rejects a start date in the past", () => {
    expect(
      getPeriodicTermIssues({
        ...validPeriodicTerms,
        firstWithdrawalWindowStart: now - 60,
      }),
    ).toContainEqual({
      path: "firstWithdrawalWindowStart",
      message: "Start date is in the past",
    })
  })

  it("requires all schedule values during full-form validation", () => {
    expect(
      getPeriodicTermIssues(
        { marketType: "periodicTerm" },
        { requireValues: true },
      ).map(({ path }) => path),
    ).toEqual([
      "firstWithdrawalWindowStart",
      "periodDuration",
      "withdrawalWindowDuration",
    ])
  })

  it("does not apply periodic constraints to another market type", () => {
    expect(
      getPeriodicTermIssues({
        marketType: "openTerm",
        periodDuration: 1,
        withdrawalWindowDuration: 1,
      }),
    ).toEqual([])
  })
})

/* eslint-disable no-bitwise -- Exercise the contract bitmasks directly. */
import { KycBanks, KycMasks } from "@wildcatfi/wildcat-sdk"
import { createInstance } from "i18next"
import type { Address, PublicClient } from "viem"

import english from "@/locales/en/en.json"

import {
  buildKycPolicy,
  describeKycAudience,
  describeKycMask,
  readAttachableKycPolicies,
  readKycPolicyPage,
} from "./policyCatalog"

describe("borrower policy summaries", () => {
  const i18n = createInstance()
  beforeAll(async () => {
    await i18n.init({ lng: "en", resources: { en: { translation: english } } })
  })

  it.each([
    [{ verified: "required" }, "Any country · Any investor type"],
    [
      { verified: "required", institutional: "required" },
      "Any country · Institutions only",
    ],
    [
      { verified: "required", countryUS: "required", accredited: "required" },
      "US lenders · Accreditation required",
    ],
    [
      {
        verified: "required",
        countryUS: "required",
        institutional: "required",
      },
      "US lenders · Institutions only",
    ],
    [
      { countryNonUS: "required", countryUS: "forbidden" },
      "Non-US lenders only",
    ],
    [
      {
        countryNonUS: "required",
        countryUS: "forbidden",
        institutional: "required",
      },
      "Non-US lenders only · Institutions only",
    ],
    [
      { verified: "required", countryUS: "forbidden" },
      "US jurisdiction excluded",
    ],
    [
      { retail: "required", sourceSoma: "required" },
      "Any country · Retail investors only · Data from Soma",
    ],
    [
      { countryUS: "required", countryNonUS: "required" },
      "Both US and non-US flags required",
    ],
  ] as const)("summarizes %j", (rules, expected) => {
    expect(describeKycAudience(buildKycPolicy(rules), i18n.t)).toBe(expected)
  })

  it("does not describe an unmapped bank or flag as unrestricted", () => {
    const core = buildKycPolicy({ verified: "required" })
    expect(
      describeKycAudience(
        [
          ...core,
          {
            bank: KycBanks.countries,
            requiredMask: KycMasks.countryUS,
            forbiddenMask: 0n,
          },
        ],
        i18n.t,
      ),
    ).toBe("Additional eligibility rules")
    expect(
      describeKycAudience(
        [{ ...core[0], requiredMask: KycMasks.accredited | (1n << 200n) }],
        i18n.t,
      ),
    ).toBe("Accreditation required · Additional eligibility rules")
  })
})

it("preserves provenance bits and the full restriction band across flag changes", () => {
  expect(
    buildKycPolicy({
      sourceWildcat: "required",
      sourceSoma: "forbidden",
      verified: "ignored",
    }),
  ).toEqual([
    {
      bank: 0,
      requiredMask: KycMasks.sourceWildcat,
      forbiddenMask: KycMasks.allRestrictions | KycMasks.sourceSoma,
    },
  ])
})

it("renders existing unknown bits and banks without assigning them invented labels", () => {
  const translate = (key: string, values?: Record<string, string | number>) =>
    values ? `${values.bank} ${values.mask}` : key
  expect(
    describeKycMask(
      0,
      KycMasks.allRestrictions | KycMasks.verified | (1n << 200n),
      translate,
    ),
  ).toEqual([
    "admin.kyc.flags.allRestrictions",
    "admin.kyc.flags.verified",
    `0 0x${(1n << 200n).toString(16)}`,
  ])
  expect(describeKycMask(1, 8n, translate)).toEqual(["1 0x8"])
  expect(describeKycMask(0, KycMasks.locked, translate)).toEqual([
    "admin.kyc.flags.locked",
  ])
})

it("pages from newest to oldest at one block, including disabled policies", async () => {
  const addresses = Array.from(
    { length: 9 },
    (_, i) => `0x${String(i + 1).padStart(40, "0")}` as Address,
  )
  const readContract = jest.fn(async ({ functionName, args }) =>
    functionName === "getRoleProvidersCount"
      ? BigInt(addresses.length)
      : addresses.slice(Number(args[0]), Number(args[1])),
  )
  const multicall = jest.fn(async () => [
    "Policy",
    buildKycPolicy({ verified: "required" }),
    false,
  ])
  const client = {
    getBlockNumber: async () => 15n,
    readContract,
    multicall,
  } as unknown as PublicClient
  const first = await readKycPolicyPage(client, addresses[0], 1)
  const last = await readKycPolicyPage(client, addresses[0], 2)
  expect(first.pages).toBe(2)
  expect(first.policies.map(({ address }) => address)).toEqual(
    addresses.slice(1).reverse(),
  )
  expect(last.policies).toHaveLength(1)
  expect(last.policies[0]).toMatchObject({
    address: addresses[0],
    attachmentEnabled: false,
  })
  expect(readContract).toHaveBeenCalledWith(
    expect.objectContaining({ blockNumber: 15n, args: [1n, 9n] }),
  )
  expect(multicall).toHaveBeenCalledWith(
    expect.objectContaining({ blockNumber: 15n }),
  )
})

it("lists all attachable policies across admin pages at the same block", async () => {
  const addresses = Array.from(
    { length: 11 },
    (_, i) => `0x${(i + 1).toString(16).padStart(40, "0")}` as Address,
  )
  const enabled = addresses.map((_, i) => i !== 9)
  const expected = addresses.filter((_, i) => enabled[i]).reverse()
  const banks = expected.map((_, i) => [
    { bank: 0, requiredMask: BigInt(i + 1), forbiddenMask: 0n },
  ])
  const multicall = jest
    .fn()
    .mockResolvedValueOnce(enabled)
    .mockResolvedValueOnce(expected.map((_, i) => `Policy ${i}`))
    .mockResolvedValueOnce(banks)
  const client = {
    getBlockNumber: async () => 17n,
    readContract: async () => addresses,
    multicall,
  } as unknown as PublicClient
  const policies = await readAttachableKycPolicies(client, addresses[0])
  expect(policies).toEqual(
    expected.map((address, i) => ({
      address,
      name: `Policy ${i}`,
      banks: banks[i],
    })),
  )
  expect(
    multicall.mock.calls[2][0].contracts.map(
      ({
        address,
        functionName,
      }: {
        address: Address
        functionName: string
      }) => [address, functionName],
    ),
  ).toEqual(expected.map((address) => [address, "policies"]))
  expect(multicall.mock.calls.every(([call]) => call.blockNumber === 17n)).toBe(
    true,
  )
})

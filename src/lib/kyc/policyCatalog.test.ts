/* eslint-disable no-bitwise -- Exercise the contract bitmasks directly. */
import { KycMasks } from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"

import {
  buildKycPolicy,
  describeKycMask,
  readAttachableKycPolicies,
  readKycPolicyPage,
} from "./policyCatalog"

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
  const multicall = jest
    .fn()
    .mockResolvedValueOnce(enabled)
    .mockResolvedValueOnce(expected.map((_, i) => `Policy ${i}`))
  const client = {
    getBlockNumber: async () => 17n,
    readContract: async () => addresses,
    multicall,
  } as unknown as PublicClient
  const policies = await readAttachableKycPolicies(client, addresses[0])
  expect(policies).toEqual(
    expected.map((address, i) => ({ address, name: `Policy ${i}` })),
  )
  expect(multicall.mock.calls.every(([call]) => call.blockNumber === 17n)).toBe(
    true,
  )
})

import { type Address, type PublicClient, zeroAddress } from "viem"

import {
  checkNewKycMarket,
  readKycMarketAuthorization,
} from "./marketAuthorization"

const borrower = "0x0000000000000000000000000000000000000001"
const policy = "0x0000000000000000000000000000000000000012"
const target = { hooks: borrower, hooksFactory: policy } as const

it.each([
  [[2, 2, true], [true], "No KYC market slots"],
  [[2, 0, false], [true], "factory is not approved"],
  [[2, 0, true], [false], "policy is unavailable"],
] as const)(
  "rechecks capacity %j and attachment eligibility %j before deployment",
  async (capacity, enabled, error) => {
    const multicall = jest.fn()
    const client = {
      getBlockNumber: async () => 5n,
      multicall,
    } as unknown as PublicClient
    const selected = [{ address: policy, name: "Verified" }]
    multicall.mockResolvedValueOnce(capacity).mockResolvedValueOnce(enabled)
    await expect(
      checkNewKycMarket(client, borrower, policy, selected),
    ).rejects.toThrow(error)
    expect(
      multicall.mock.calls.every(([call]) => call.blockNumber === 5n),
    ).toBe(true)
  },
)

it("reserves against deployed markets once per hook and respects reclaimed slots and borrower rotation", async () => {
  // Both the TTL and trailing indices are nonzero so an incorrect address slice fails.
  const word = BigInt(policy) * 2n ** 64n + 7n * 2n ** 224n + 9n
  const readContract = jest.fn(async () => [word])
  const multicall = jest.fn()
  const client = {
    getBlockNumber: async () => 5n,
    readContract,
    multicall,
  } as unknown as PublicClient
  async function read(
    count: number,
    approved: number,
    reclaimed: number,
    reserveNext = false,
    chargedTo: Address = borrower,
  ) {
    multicall
      .mockResolvedValueOnce([true])
      .mockResolvedValueOnce([
        borrower,
        BigInt(count),
        {
          approvedMarketCount: approved,
          reclaimedMarketCount: reclaimed,
          borrower: chargedTo,
        },
      ])
      .mockResolvedValueOnce([2, approved - reclaimed, true])
    return readKycMarketAuthorization(client, target, reserveNext)
  }
  expect(await read(1, 0, 0, false, zeroAddress)).toMatchObject({
    target: 1,
    slotsNeeded: 1,
    covered: false,
    canAuthorize: true,
  })
  expect(multicall.mock.calls[0][0].contracts[0].args).toEqual([policy])
  expect(await read(1, 1, 0)).toMatchObject({ covered: true, slotsNeeded: 0 })
  expect(await read(1, 1, 0, true)).toMatchObject({
    target: 2,
    slotsNeeded: 1,
    canAuthorize: true,
  })
  expect(await read(1, 2, 0, true)).toMatchObject({
    covered: true,
    slotsNeeded: 0,
  })
  expect(await read(2, 2, 0, true)).toMatchObject({
    covered: false,
    canAuthorize: false,
  })
  expect(await read(1, 1, 1)).toMatchObject({ covered: false })
  expect(await read(1, 1, 1, true)).toMatchObject({ canAuthorize: true })
  expect(await read(1, 1, 0, true, policy)).toMatchObject({
    canAuthorize: false,
  })
  multicall.mockResolvedValueOnce([false])
  expect(await readKycMarketAuthorization(client, target, true)).toBeNull()
})

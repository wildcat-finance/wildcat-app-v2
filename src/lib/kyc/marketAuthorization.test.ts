import { prepareAuthorizeKycHooks } from "@wildcatfi/wildcat-sdk"
import { type Address, type PublicClient, zeroAddress } from "viem"

import {
  authorizeDeployedKycMarket,
  checkNewKycMarket,
  readKycMarketAuthorization,
  selectKycReclaimClaims,
  type KycReclaimableHooks,
  sepoliaKycFactory,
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
    const multicall = jest.fn().mockResolvedValue([false, 0n])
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
  const multicall = jest.fn().mockResolvedValue([false, 0n])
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

it("confirms the one-slot authorization on chain, then skips it on a retry", async () => {
  const market = "0x0000000000000000000000000000000000000020"
  const submit = jest.fn().mockResolvedValue(undefined)
  const readContract = jest.fn()
  const multicall = jest.fn()
  const client = {
    getBlockNumber: async () => 5n,
    readContract,
    multicall,
  } as unknown as PublicClient
  const setup = (count: number, approved: number, active: boolean) => {
    multicall
      .mockResolvedValueOnce([
        target.hooksFactory,
        BigInt(target.hooks) * 2n ** 96n,
      ])
      .mockResolvedValueOnce([true])
      .mockResolvedValueOnce([
        borrower,
        BigInt(count),
        { borrower, approvedMarketCount: approved, reclaimedMarketCount: 0 },
      ])
      .mockResolvedValueOnce([3, approved, true])
    readContract.mockImplementation(async ({ functionName }) =>
      functionName === "getPullProviders"
        ? [BigInt(policy) * 2n ** 64n]
        : active,
    )
    return authorizeDeployedKycMarket(
      client,
      market,
      borrower,
      target.hooksFactory,
      submit,
    )
  }
  await expect(setup(1, 0, false)).rejects.toThrow(
    "still need KYC authorization",
  )
  expect(submit).toHaveBeenCalledWith(
    prepareAuthorizeKycHooks(
      sepoliaKycFactory,
      target.hooksFactory,
      target.hooks,
      1,
    ),
  )
  await setup(1, 0, true)
  await setup(1, 1, true)
  await expect(setup(2, 0, false)).rejects.toThrow("shared hooks slot count")
  expect(submit).toHaveBeenCalledTimes(2)
})

it("absorbs excess markets on donor hooks before counting a freed slot", () => {
  const donor: KycReclaimableHooks = {
    hooks: policy,
    approved: 2,
    deployed: 3,
    closed: [0, 2],
  }
  expect(selectKycReclaimClaims([donor], 1)).toEqual({
    claims: [
      { hooksInstance: policy, marketIndex: 0n },
      { hooksInstance: policy, marketIndex: 2n },
    ],
    freed: 1,
    targetFreed: 0,
  })
  expect(selectKycReclaimClaims([{ ...donor, closed: [2] }], 1).claims).toEqual(
    [],
  )
})

it("can cover an increase on the same hooks after the borrower's allowance was cut", () => {
  const closed = (hooks: Address) => ({
    hooks,
    approved: 1,
    deployed: 1,
    closed: [0],
  })
  expect(
    selectKycReclaimClaims([closed(policy), closed(borrower)], 2, borrower, 1),
  ).toEqual({
    claims: [{ hooksInstance: borrower, marketIndex: 0n }],
    freed: 1,
    targetFreed: 1,
  })
})

it("authorizes a new market with a closed market claim when the allowance is full", async () => {
  const market = "0x0000000000000000000000000000000000000020"
  const donor = "0x0000000000000000000000000000000000000030"
  const closedMarket = "0x0000000000000000000000000000000000000040"
  const record = { borrower, approvedMarketCount: 0, reclaimedMarketCount: 0 }
  const multicall = jest
    .fn()
    .mockResolvedValueOnce([
      target.hooksFactory,
      BigInt(target.hooks) * 2n ** 96n,
    ])
    .mockResolvedValueOnce([true])
    .mockResolvedValueOnce([borrower, 1n, record])
    .mockResolvedValueOnce([1, 1, true])
    .mockResolvedValueOnce([true, 1n])
    .mockResolvedValueOnce([
      { hooksFactory: target.hooksFactory, approvedMarketCount: 1 },
    ])
    .mockResolvedValueOnce([[closedMarket]])
    .mockResolvedValueOnce([true, false])
  const client = {
    getBlockNumber: async () => 5n,
    multicall,
    readContract: jest
      .fn()
      .mockResolvedValueOnce([BigInt(policy) * 2n ** 64n])
      .mockResolvedValueOnce([donor])
      .mockResolvedValueOnce(true),
  } as unknown as PublicClient
  const submit = jest.fn().mockResolvedValue(undefined)
  await authorizeDeployedKycMarket(
    client,
    market,
    borrower,
    target.hooksFactory,
    submit,
  )
  expect(submit).toHaveBeenCalledWith(
    prepareAuthorizeKycHooks(
      sepoliaKycFactory,
      target.hooksFactory,
      target.hooks,
      1,
      [{ hooksInstance: donor, marketIndex: 0n }],
    ),
  )
  expect(
    multicall.mock.calls
      .slice(1)
      .every(([request]) => request.blockNumber === 5n),
  ).toBe(true)
})

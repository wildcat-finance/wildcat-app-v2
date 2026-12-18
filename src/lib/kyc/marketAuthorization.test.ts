/** @jest-environment node */

import { toHex, type Address, type PublicClient } from "viem"

import {
  checkNewKycMarket,
  readKycReclaimableMarkets,
  selectKycReclaimClaims,
} from "./marketAuthorization"

it("only reuses closed, empty markets and preserves the original market index", async () => {
  const addr = (n: number) => toHex(n, { size: 20 })
  const factory = addr(1)
  const hooksFactory = addr(2)
  const hooks = addr(3)
  const borrower = addr(4)
  const policies = [{ address: addr(5), name: "Verified" }]
  const markets = [
    { address: addr(6), closed: false, supply: 0n, reclaimed: false },
    { address: addr(7), closed: true, supply: 0n, reclaimed: true },
    { address: addr(8), closed: true, supply: 1n, reclaimed: false },
  ]
  const reads: Record<string, unknown> = {
    borrowerAllowance: 2,
    usedSlots: 2,
    isApprovedHooksFactory: true,
    isProviderAttachmentEnabled: true,
    slotReclamationEnabled: true,
    getBorrowerAuthorizedHooksCount: 1n,
    getBorrowerAuthorizedHooks: [hooks],
    getHooksAuthorization: { hooksFactory, approvedMarketCount: 3 },
    getMarketsForHooksInstance: markets.map(({ address }) => address),
  }
  type Call = { address: Address; functionName: string; args?: Address[] }
  const read = ({ functionName, address, args }: Call) => {
    const market = markets.find((m) => m.address === address)
    if (functionName === "isClosed") return market?.closed
    if (functionName === "scaledTotalSupply") return market?.supply
    if (functionName === "closedMarketReclaimed")
      return markets.find((m) => m.address === args?.[0])?.reclaimed
    if (!(functionName in reads)) throw new Error(functionName)
    return reads[functionName]
  }
  const client = {
    getBlockNumber: async () => 123n,
    readContract: async (call: Call) => read(call),
    multicall: async ({ contracts }: { contracts: Call[] }) =>
      contracts.map(read),
  } as unknown as PublicClient

  const check = () =>
    checkNewKycMarket(client, factory, borrower, hooksFactory, policies)
  await expect(check()).rejects.toMatchObject({ code: "noSlot" })
  markets[2].supply = 0n
  await expect(check()).resolves.toBeUndefined()
  const available = await readKycReclaimableMarkets(client, factory, borrower)
  expect(selectKycReclaimClaims(available, 1).claims).toEqual([
    { hooksInstance: hooks, marketIndex: 2n },
  ])
})

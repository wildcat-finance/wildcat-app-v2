import { KycMasks } from "@wildcatfi/wildcat-sdk"
import type { Address, PublicClient } from "viem"

import {
  changeLenderFlag,
  lenderFlagUpdate,
  readRegisteredKycLenders,
} from "./lenderRegistry"

it("sets a jurisdiction and clears its opposite even if another keeper adds it after the read", () => {
  const original = KycMasks.verified + 2n ** 200n
  const edits = changeLenderFlag({}, "countryUS", true)
  expect(lenderFlagUpdate(original, edits)).toEqual({
    flags: original + KycMasks.countryUS,
    setMask: KycMasks.countryUS,
    clearMask: KycMasks.countryNonUS,
  })
  expect(
    lenderFlagUpdate(original, changeLenderFlag(edits, "countryUS", false)),
  ).toEqual({
    flags: original,
    setMask: 0n,
    clearMask: 0n,
  })
})

it("reads every registration at the same block when the registry spans several ranges", async () => {
  const lenders = Array.from(
    { length: 201 },
    (_, i) => `0x${(i + 1).toString(16).padStart(40, "0")}` as Address,
  )
  const readContract = jest.fn(async ({ args: [start, end] }) =>
    lenders.slice(Number(start), Number(end)),
  )
  const client = { getBlockNumber: jest.fn(async () => 12n), readContract }
  expect(
    await readRegisteredKycLenders(
      client as unknown as PublicClient,
      lenders[0],
    ),
  ).toEqual(lenders)
  expect(readContract.mock.calls).toEqual([
    [expect.objectContaining({ blockNumber: 12n, args: [0n, 200n] })],
    [expect.objectContaining({ blockNumber: 12n, args: [200n, 400n] })],
  ])
})

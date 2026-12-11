import { kycRoleProviderFactoryAbi, typechain } from "@wildcatfi/wildcat-sdk"
import {
  encodeFunctionData,
  type Address,
  type Hex,
  type PublicClient,
} from "viem"

export type KycBorrowerAllowance = {
  allowance: number
  usedSlots: number
}

export async function readKycBorrowerAllowance(
  client: PublicClient,
  factory: Address,
  borrower: Address,
): Promise<KycBorrowerAllowance> {
  const contract = { address: factory, abi: kycRoleProviderFactoryAbi } as const
  const [allowance, usedSlots] = await client.multicall({
    allowFailure: false,
    contracts: [
      { ...contract, functionName: "borrowerAllowance", args: [borrower] },
      { ...contract, functionName: "usedSlots", args: [borrower] },
    ],
  })
  return { allowance, usedSlots }
}

export function buildSetBorrowerAllowanceTx(
  factory: Address,
  borrower: Address,
  allowance: number,
): { to: Address; data: Hex } {
  return {
    to: factory,
    data: encodeFunctionData({
      abi: kycRoleProviderFactoryAbi,
      functionName: "setBorrowerAllowance",
      args: [borrower, allowance],
    }),
  }
}

export async function readRegisteredBorrowers(
  client: PublicClient,
  controller: Address,
): Promise<readonly Address[]> {
  return client.readContract({
    address: controller,
    abi: typechain.WildcatArchController__factory.abi,
    functionName: "getRegisteredBorrowers",
    args: [],
  })
}

import { utils } from "ethers"

import { ExportRpc, ExportRpcError, toBlockHex } from "./rpc"
import { decodeAccountingResult, metadataInterface } from "../abi/registry"

export async function contractRead<T>(
  rpc: ExportRpc,
  address: string,
  functionName: string,
  args: unknown[],
  block: number,
): Promise<T> {
  const data = metadataInterface.encodeFunctionData(functionName, args)
  const result = await rpc.call<string>("eth_call", [
    { to: address, data },
    toBlockHex(block),
  ])
  const decoded = decodeAccountingResult(functionName, result)
  return (decoded.length === 1 ? decoded[0] : decoded) as T
}

export async function contractReadMany<T>(
  rpc: ExportRpc,
  address: string,
  calls: { functionName: string; args: unknown[]; block: number }[],
): Promise<T[]> {
  const results = await rpc.batch<string>(
    calls.map(({ functionName, args, block }) => ({
      method: "eth_call",
      params: [
        {
          to: address,
          data: metadataInterface.encodeFunctionData(functionName, args),
        },
        toBlockHex(block),
      ],
    })),
  )
  return results.map((result, index) => {
    const decoded = decodeAccountingResult(calls[index].functionName, result)
    return (decoded.length === 1 ? decoded[0] : decoded) as T
  })
}

export async function erc20Read<T>(
  rpc: ExportRpc,
  iface: utils.Interface,
  address: string,
  functionName: string,
  args: unknown[],
  block: number,
): Promise<T> {
  const data = iface.encodeFunctionData(functionName, args)
  const result = await rpc.call<string>("eth_call", [
    { to: address, data },
    toBlockHex(block),
  ])
  const decoded = iface.decodeFunctionResult(functionName, result)
  return (decoded.length === 1 ? decoded[0] : decoded) as T
}

export async function optionalUintRead(
  rpc: ExportRpc,
  address: string,
  name: string,
  block: number,
) {
  const data = metadataInterface.encodeFunctionData(name)
  try {
    const raw = await rpc.call<string>("eth_call", [
      { to: address, data },
      toBlockHex(block),
    ])
    if (raw === "0x") return undefined
    return metadataInterface
      .decodeFunctionResult(name, raw)[0]
      .toNumber() as number
  } catch (error) {
    if (
      error instanceof ExportRpcError &&
      error.category === "deterministic" &&
      /execution reverted/i.test(error.message)
    )
      return undefined
    throw error
  }
}

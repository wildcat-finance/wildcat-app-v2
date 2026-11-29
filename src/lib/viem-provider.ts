import type {
  Provider as SdkProvider,
  Signer as SdkSigner,
} from "@wildcatfi/wildcat-sdk"
import type {
  Address,
  Chain,
  Hash,
  Hex,
  PublicClient,
  TransactionReceipt,
  WalletClient,
} from "viem"

import {
  assertTransactionSucceeded,
  getBufferedGasLimit,
} from "@/utils/transactions"

type RpcRequestArgs = {
  method: string
  params?: unknown
}

type RequestClient = {
  request: (args: RpcRequestArgs) => Promise<unknown>
}

type CallTransaction = {
  to?: string
  data?: string
  from?: string
}

type SendTransactionInput = Parameters<SdkSigner["sendTransaction"]>[0]

export type ViemProviderLike = SdkProvider & {
  request: (args: RpcRequestArgs) => Promise<unknown>
  send: (method: string, params?: unknown[]) => Promise<unknown>
  call: (
    transaction: CallTransaction,
    blockNumber?: number | bigint,
  ) => Promise<Hex>
  getCode: (address: string) => Promise<Hex>
  getBlockNumber: () => Promise<number>
  approvalReplacement?: (
    hash: string,
    timeout: number,
  ) => Promise<string | undefined>
  waitForTransaction: (hash: string) => Promise<TransactionReceipt>
}

export type ViemSignerWithChainId = SdkSigner & {
  _isSigner: true
  chainId: number
  provider: ViemProviderLike
  getAddress: () => Promise<Address>
  signMessage: (message: string) => Promise<Hex>
  sendTransaction: (transaction: SendTransactionInput) => Promise<{
    hash: Hash
    wait: () => Promise<TransactionReceipt>
  }>
}

const isRequestClient = (client: unknown): client is RequestClient =>
  typeof (client as RequestClient | undefined)?.request === "function"

const normalizeValue = (
  value: SendTransactionInput["value"],
): bigint | undefined => {
  if (value === undefined) {
    return undefined
  }
  return typeof value === "bigint" ? value : BigInt(value)
}

export const createViemProvider = (
  publicClient: PublicClient,
): ViemProviderLike => {
  const request = (args: RpcRequestArgs) => {
    if (isRequestClient(publicClient)) {
      return publicClient.request(args)
    }
    throw Error("Public client does not expose an RPC request method")
  }

  return {
    request,
    send: (method, params = []) => request({ method, params }),
    call: async (
      transaction: CallTransaction,
      blockNumber?: number | bigint,
    ) => {
      const { to, data, from } = transaction
      const result = await publicClient.call({
        account: from as Address | undefined,
        to: to as Address | undefined,
        data: data as Hex | undefined,
        blockNumber:
          blockNumber === undefined ? undefined : BigInt(blockNumber),
      })
      return result.data ?? "0x"
    },
    getCode: async (address) =>
      (await publicClient.getBytecode({ address: address as Address })) ?? "0x",
    getBlockNumber: async () => Number(await publicClient.getBlockNumber()),
    approvalReplacement: async (hash, timeout) => {
      let replacement: string | undefined
      let cancelled = false
      try {
        await publicClient.waitForTransactionReceipt({
          hash: hash as Hash,
          timeout,
          onReplaced: ({ reason, replacedTransaction, transaction }) => {
            if (
              reason === "repriced" &&
              transaction.input === replacedTransaction.input
            )
              replacement = transaction.hash
            else cancelled = true
          },
        })
      } catch {
        // Receipt and allowance polling continue after a transport failure.
        return undefined
      }
      if (cancelled)
        throw Error("Approval transaction was replaced or cancelled")
      return replacement
    },
    waitForTransaction: async (hash) => {
      const receipt = await publicClient.waitForTransactionReceipt({
        hash: hash as Hash,
      })
      return assertTransactionSucceeded(receipt, hash)
    },
  }
}

export const createViemSigner = ({
  walletClient,
  publicClient,
}: {
  walletClient: WalletClient
  publicClient: PublicClient
}): ViemSignerWithChainId | undefined => {
  const account = walletClient.account?.address
  const chain = walletClient.chain as Chain | undefined
  if (!account || !chain) {
    return undefined
  }

  const provider = createViemProvider(publicClient)

  return {
    _isSigner: true,
    chainId: chain.id,
    provider,
    call: provider.call,
    getAddress: async () => account,
    signMessage: (message) =>
      walletClient.signMessage({
        account,
        message,
      }),
    sendTransaction: async ({ to, data, value }) => {
      const request = {
        account,
        to: to as Address | undefined,
        data: data as Hex | undefined,
        value: normalizeValue(value),
      }
      const estimatedGas = await publicClient.estimateGas(request)
      const hash = await walletClient.sendTransaction({
        chain,
        ...request,
        gas: getBufferedGasLimit(estimatedGas),
      })
      return {
        hash,
        wait: () => provider.waitForTransaction(hash),
      }
    },
  }
}

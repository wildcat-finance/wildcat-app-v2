import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { typechain } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import type { Abi, Address, Hex, PublicClient } from "viem"
import { useAccount, usePublicClient } from "wagmi"

import { QueryKeys } from "@/config/query-keys"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useEthersSigner } from "@/hooks/useEthersSigner"
import { useSafeTransaction } from "@/hooks/useSafeTransaction"
import {
  type ContractErrorDecoder,
  describeContractRevert,
} from "@/utils/contractErrors"
import { invalidateMarketListQueries } from "@/utils/marketListQueries"
import {
  assertTransactionSucceeded,
  isSafeExecutionTimeoutError,
} from "@/utils/transactions"

type HooksSigner = NonNullable<ReturnType<typeof useEthersSigner>>

export type HooksTransactionSafe = {
  connected: boolean
  chainId?: number
  submitSafeTransaction: ReturnType<
    typeof useSafeTransaction
  >["submitSafeTransaction"]
  resumeSafeTransaction: ReturnType<
    typeof useSafeTransaction
  >["resumeSafeTransaction"]
}

export type SendHooksTransactionInput = {
  chainId: number
  signer?: HooksSigner
  safe: HooksTransactionSafe
  to: Address
  data: Hex
  intent: string[]
  onHash?: (hash: string) => void
}

export async function sendHooksTransaction({
  chainId,
  signer,
  safe,
  to,
  data,
  intent,
  onHash,
}: SendHooksTransactionInput): Promise<string> {
  if (safe.connected) {
    if (safe.chainId !== chainId) throw Error("Wallet is on the wrong network")
    const safeIntent = [...intent, to, data]
    const pending = safe.resumeSafeTransaction(safeIntent, onHash)
    if (pending) return pending
    return safe.submitSafeTransaction(
      safeIntent,
      [{ to, data, value: "0" }],
      onHash,
    )
  }
  if (!signer) throw Error("Wallet is not connected")
  if (signer.chainId !== chainId) throw Error("Wallet is on the wrong network")
  const tx = await signer.sendTransaction({ to, data })
  onHash?.(tx.hash)
  const receipt = await tx.wait()
  assertTransactionSucceeded(receipt, tx.hash)
  return tx.hash
}

export type HooksSendVariables = {
  to: Address
  data: Hex
  intent: string[]
  errorAbi: Abi | ContractErrorDecoder
  onHash?: (hash: string) => void
}

export function useHooksTransaction({
  chainId,
  hooks,
}: {
  chainId: number
  hooks?: Address
}) {
  const signer = useEthersSigner()
  const client = useQueryClient()
  const publicClient = usePublicClient({ chainId })
  const { address, isConnected } = useAccount()
  const { targetChainId, isWrongNetwork } = useCurrentNetwork()
  const safe = useSafeTransaction()
  const { t } = useTranslation()

  const authority = useQuery({
    queryKey: QueryKeys.Kyc.GET_KYC_HOOKS_AUTHORITY(chainId, hooks),
    enabled: !!hooks && !!publicClient,
    queryFn: async () =>
      (publicClient as PublicClient).readContract({
        address: hooks as Address,
        abi: typechain.IOpenTermHooks__factory.abi,
        functionName: "borrower",
      }),
    refetchInterval: 15_000,
  })

  const sender = safe.connected ? safe.safe.safeAddress : address
  const canWrite =
    !authority.isError &&
    (isConnected || safe.connected) &&
    targetChainId === chainId &&
    !isWrongNetwork &&
    !!sender &&
    !!authority.data &&
    sender.toLowerCase() === authority.data.toLowerCase()

  const send = useMutation<string, unknown, HooksSendVariables>({
    mutationFn: async ({ to, data, intent, onHash }) => {
      if (isWrongNetwork) throw Error("Wallet is on the wrong network")
      const hash = await sendHooksTransaction({
        chainId,
        signer,
        onHash,
        safe: {
          connected: safe.connected,
          chainId: safe.safe.chainId,
          submitSafeTransaction: safe.submitSafeTransaction,
          resumeSafeTransaction: safe.resumeSafeTransaction,
        },
        to,
        data,
        intent,
      })
      if (publicClient)
        await (publicClient as PublicClient)
          .waitForTransactionReceipt({ hash: hash as Hex, timeout: 30_000 })
          .catch(() => undefined)
      return hash
    },
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: QueryKeys.Kyc.GET_KYC_HOOKS_AUTHORITY(chainId),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Kyc.GET_KYC_CAPACITY(chainId),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Kyc.GET_ATTACHABLE_KYC_POLICIES(chainId),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Kyc.GET_KYC_HOOKS_AUTHORIZATION(chainId),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Kyc.GET_ROLE_PROVIDER_ATTACHMENT(chainId),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Borrower.GET_POLICY(chainId),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Markets.GET_MARKET(chainId),
      })
      invalidateMarketListQueries({ client, chainId })
    },
  })

  const describeError = (error: unknown) =>
    isSafeExecutionTimeoutError(error)
      ? t("common.kyc.pending")
      : describeContractRevert(error, send.variables?.errorAbi) ??
        t("borrower.kyc.txFailed")

  const errorMessage = send.error ? describeError(send.error) : undefined

  return { authority, canWrite, send, errorMessage, sender }
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  baseAccessControlsErrorAbi,
  iOpenTermHooksAbi,
  kycRegistryAbi,
  kycRoleProviderFactoryAbi,
  type PartialTransaction,
  SupportedChainId,
  toSafeTransactionInput,
} from "@wildcatfi/wildcat-sdk"
import { type Address, isAddressEqual } from "viem"
import { useAccount } from "wagmi"

import { QueryKeys } from "@/config/query-keys"
import { useEthersProvider } from "@/hooks/useEthersSigner"
import { useScreenedSafeAppsSDK as useSafeAppsSDK } from "@/hooks/useScreenedSafeAppsSDK"
import { sepoliaKycFactory } from "@/lib/kyc/marketAuthorization"
import { describeContractError } from "@/utils/contractErrors"
import { invalidateMarketListQueries } from "@/utils/marketListQueries"
import {
  isFinalSafeTransactionError,
  sendTransactionAndWait,
  toViemTransactionRequest,
  waitForSubmittedTransaction,
} from "@/utils/transactions"

export const useRoleProviderAdmin = (
  chainId: SupportedChainId,
  contract: Address,
  kind: "kycFactory" | "hooks" | "kycRegistry" | "kycAuthorization",
) => {
  const { publicClient, walletClient, provider, targetChainId } =
    useEthersProvider({ chainId })
  const wallet = useAccount()
  const { connected: inSafe, safe, sdk } = useSafeAppsSDK()
  const client = useQueryClient()
  const actor = inSafe ? (safe.safeAddress as Address) : wallet.address
  const correctChain =
    targetChainId === chainId &&
    (inSafe ? safe.chainId : wallet.chainId) === chainId
  const isKeeperRole = kind === "kycRegistry"
  const isKycAuthorization = kind === "kycAuthorization"
  const recipient = isKycAuthorization ? sepoliaKycFactory : contract
  const abi = {
    hooks: baseAccessControlsErrorAbi,
    kycFactory: kycRoleProviderFactoryAbi,
    kycRegistry: kycRegistryAbi,
    kycAuthorization: kycRoleProviderFactoryAbi,
  }[kind]

  const readAuthority = async () => {
    if (!publicClient) throw Error("Network connection unavailable")
    if (isKeeperRole) {
      if (!actor || chainId !== SupportedChainId.Sepolia) return null
      const keeper = await publicClient.readContract({
        address: contract,
        abi: kycRegistryAbi,
        functionName: "isKeeper",
        args: [actor],
      })
      return keeper ? actor : null
    }
    // borrower() returns the current hooks administrator on both protocol generations.
    return kind === "hooks" || isKycAuthorization
      ? publicClient.readContract({
          address: contract,
          abi: iOpenTermHooksAbi,
          functionName: "borrower",
        })
      : publicClient.readContract({
          address: contract,
          abi: kycRoleProviderFactoryAbi,
          functionName: "administrator",
        })
  }
  const authority = useQuery({
    queryKey: [
      "roleProviderAdmin",
      chainId,
      kind,
      contract,
      isKeeperRole ? actor : null,
    ],
    queryFn: readAuthority,
    enabled:
      !!publicClient &&
      (!isKeeperRole || (!!actor && chainId === SupportedChainId.Sepolia)),
    refetchInterval: 15_000,
  })
  const canWrite =
    !!actor &&
    correctChain &&
    !!authority.data &&
    !authority.isError &&
    isAddressEqual(actor, authority.data) &&
    (inSafe || !!walletClient?.account)
  const transaction = useMutation({
    mutationFn: async (
      input: PartialTransaction | (() => Promise<PartialTransaction>),
    ) => {
      const tx = typeof input === "function" ? await input() : input
      const currentAuthority = canWrite && (await readAuthority())
      if (
        !currentAuthority ||
        !actor ||
        !publicClient ||
        !provider ||
        (isKycAuthorization && chainId !== SupportedChainId.Sepolia) ||
        !isAddressEqual(tx.to as Address, recipient) ||
        !isAddressEqual(actor, currentAuthority)
      ) {
        throw Error(
          isKeeperRole
            ? "Connect a registry keeper wallet on Sepolia."
            : "Connect the current administrator wallet on the selected network.",
        )
      }
      if (inSafe) {
        // A Safe proposal may outlive the wizard. Resume the same authorization from the market page.
        const proposalKey = isKycAuthorization
          ? `wildcat:kyc-authorization:${chainId}:${actor}:${recipient}:${tx.data}`
          : undefined
        let hash = proposalKey ? localStorage.getItem(proposalKey) : null
        if (!hash) {
          await publicClient.call({
            account: actor,
            ...toViemTransactionRequest(tx),
          })
          const { safeTxHash } = await sdk.txs.send({
            txs: [toSafeTransactionInput(tx)],
          })
          hash = safeTxHash
          if (proposalKey) localStorage.setItem(proposalKey, hash)
        }
        try {
          await waitForSubmittedTransaction({
            provider,
            hash,
            safeConnected: true,
            safeSdk: sdk,
          })
          if (proposalKey) localStorage.removeItem(proposalKey)
        } catch (error) {
          if (proposalKey && isFinalSafeTransactionError(error))
            localStorage.removeItem(proposalKey)
          throw error
        }
      } else {
        if (
          !walletClient?.account ||
          walletClient.chain?.id !== chainId ||
          !isAddressEqual(walletClient.account.address, actor)
        )
          throw Error("Wallet account or network changed.")
        await sendTransactionAndWait(publicClient, walletClient, tx, {
          errorAbi: abi,
        })
      }
    },
    onSuccess: async () => {
      if (isKycAuthorization) {
        await client.invalidateQueries({
          queryKey: ["kycFactory", chainId, recipient],
        })
        return
      }
      if (kind !== "hooks") {
        await client.invalidateQueries({
          queryKey: [kind, chainId, contract],
        })
        return
      }
      invalidateMarketListQueries({ client, chainId })
      client.invalidateQueries({
        queryKey: QueryKeys.Borrower.GET_POLICY(chainId, contract),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Borrower.GET_HOOKS_DATA(chainId),
      })
      client.invalidateQueries({
        queryKey: QueryKeys.Borrower.GET_HOOKS_DATA_WITH_SUBGRAPH(chainId),
      })
      // One hooks instance can affect accounts on several markets.
      await Promise.all([
        client.invalidateQueries({
          queryKey: ["roleProvider", chainId, contract],
        }),
        client.invalidateQueries({
          queryKey: QueryKeys.Lender.GET_MARKET_ACCOUNT_PREFIX(chainId),
        }),
        client.invalidateQueries({
          queryKey: QueryKeys.Markets.GET_MARKET(chainId),
        }),
      ])
    },
  })

  return {
    isKeeperRole,
    publicClient,
    provider,
    actor,
    correctChain,
    authority,
    canWrite,
    transaction,
    transactionError: transaction.isError
      ? describeContractError(transaction.error, abi)
      : undefined,
  }
}

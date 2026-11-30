import { useCallback } from "react"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Address } from "viem"
import { useAccount, usePublicClient } from "wagmi"

import {
  isLenderType,
  LENDER_KYC_LIST_POLL_INTERVAL_MS,
  LENDER_KYC_ROLE_PROVIDER_ABI,
  LENDER_KYC_ROLE_PROVIDERS,
  LENDER_KYC_SIGNATURE_MAX_AGE_MS,
} from "@/config/lender-kyc"
import { QueryKeys } from "@/config/query-keys"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useEthersSigner } from "@/hooks/useEthersSigner"
import { useSafeMessageSigning } from "@/hooks/useSafeMessageSigning"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useWagmiHydrated } from "@/hooks/useWagmiHydrated"
import {
  isLenderKycNonceConsumed,
  lenderKycApi,
} from "@/lib/lenderKyc/apiClient"
import {
  LenderKycDetailsResult,
  LenderKycSavedProfile,
  LenderKycTermsRef,
  LenderKycVerificationState,
  LenderKycWalletStatus,
} from "@/lib/lenderKyc/types"
import {
  buildLenderKycMessage,
  LenderKycDetails,
  LenderKycMessageKind,
  normalizeLenderKycDetails,
} from "@/utils/lenderKycMessage"

let serverClockOffsetMs = 0

const issueNonce = async (address: string, chainId: number) => {
  const issued = await lenderKycApi.issueNonce(address, chainId)
  const serverTime = Date.parse(issued.issuedAt)
  if (Number.isFinite(serverTime)) {
    serverClockOffsetMs = serverTime - Date.now()
  }
  return issued
}

type PendingContext = Record<string, string | number | boolean>

/// The terms a pending Safe request was issued for, stored with its nonce so a
/// resumed request rebuilds exactly the message the Safe owners are signing.
const parsePendingTerms = (
  context?: PendingContext,
): LenderKycTermsRef | undefined =>
  typeof context?.termsVersion === "string" &&
  typeof context.termsHash === "string"
    ? { version: context.termsVersion, plaintextSha256: context.termsHash }
    : undefined

const parsePendingDetails = (
  context?: Record<string, string | number | boolean>,
): LenderKycDetails | undefined => {
  if (
    context?.kind !== "details" ||
    typeof context.detailsKey !== "string" ||
    typeof context.nonce !== "string" ||
    typeof context.secret !== "string"
  ) {
    return undefined
  }
  try {
    const parsed: unknown = JSON.parse(context.detailsKey)
    if (!parsed || typeof parsed !== "object") return undefined
    const { fullName, email, companyName, lenderTypes } = parsed as Record<
      string,
      unknown
    >
    if (
      typeof fullName !== "string" ||
      typeof email !== "string" ||
      typeof companyName !== "string" ||
      !Array.isArray(lenderTypes) ||
      !lenderTypes.every(isLenderType)
    ) {
      return undefined
    }
    return normalizeLenderKycDetails({
      fullName,
      email,
      companyName,
      lenderTypes,
    })
  } catch {
    return undefined
  }
}

export const usePendingSafeLenderKycDetails = () => {
  const { safeConnected, getPendingForFlow } = useSafeMessageSigning()

  return useCallback(
    (address: string, chainId: number): LenderKycDetails | undefined => {
      if (!safeConnected) return undefined
      return getPendingForFlow("lender-kyc", address, chainId)
        .filter(
          (record) =>
            record.status !== "failed" &&
            (!record.expiresAt || record.expiresAt > Date.now()),
        )
        .flatMap((record) => {
          const details = parsePendingDetails(record.context)
          const terms = parsePendingTerms(record.context)
          if (!details || !terms) return []
          const rebuilt = buildLenderKycMessage({
            kind: "details",
            address: address.toLowerCase(),
            chainId,
            nonce: String(record.context?.nonce),
            timeSigned: record.timeSigned,
            terms,
            details,
          })
          return rebuilt === record.message ? [details] : []
        })[0]
    },
    [safeConnected, getPendingForFlow],
  )
}

type SignLenderKycInput = {
  address: string
  chainId: number
  isStillRelevant?: () => boolean
} & (
  | {
      kind: Extract<LenderKycMessageKind, "details">
      details: LenderKycDetails
    }
  | { kind: Extract<LenderKycMessageKind, "ownership"> }
)

export type SignLenderKycResult =
  | { kind: "details"; result: LenderKycDetailsResult }
  | { kind: "ownership"; profile: LenderKycSavedProfile }

export const useLenderKycEntryAvailable = () => {
  const { address, isConnected, isConnecting, isReconnecting } = useAccount()
  const isWalletHydrated = useWagmiHydrated()
  const { isWrongNetwork } = useCurrentNetwork()
  return (
    isWalletHydrated &&
    !isConnecting &&
    !isReconnecting &&
    isConnected &&
    !!address &&
    !isWrongNetwork
  )
}

export const useLenderKycWalletStatus = (
  address: string | undefined,
  chainId: number,
) =>
  useQuery({
    queryKey: QueryKeys.LenderKyc.GET_WALLET_STATUS(chainId, address),
    queryFn: () => lenderKycApi.getWalletStatus(address as string, chainId),
    enabled: !!address,
    retry: false,
    refetchOnWindowFocus: false,
  })

export const isLenderKycTermsOutdated = (
  status: LenderKycWalletStatus | undefined,
) =>
  !!status?.acceptedTerms &&
  status.acceptedTerms.version !== status.currentTerms.version

export const useLenderKycCurrentTerms = (enabled: boolean) =>
  useQuery({
    queryKey: QueryKeys.LenderKyc.GET_CURRENT_TERMS(),
    queryFn: () => lenderKycApi.getCurrentTerms(),
    enabled,
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  })

export const useLenderKycListMembership = (
  address: string | undefined,
  chainId: number,
  pollUntilListed = false,
) => {
  const roleProvider = LENDER_KYC_ROLE_PROVIDERS[chainId]
  const publicClient = usePublicClient({ chainId })

  return useQuery({
    queryKey: QueryKeys.LenderKyc.GET_LIST_MEMBERSHIP(chainId, address),
    queryFn: async () => {
      if (!publicClient || !roleProvider || !address) return false
      const addedAt = await publicClient.readContract({
        address: roleProvider,
        abi: LENDER_KYC_ROLE_PROVIDER_ABI,
        functionName: "addedAt",
        args: [address as Address],
      })
      return addedAt > BigInt(0)
    },
    enabled: !!address && !!roleProvider && !!publicClient,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: (query) =>
      pollUntilListed && !query.state.data
        ? LENDER_KYC_LIST_POLL_INTERVAL_MS
        : false,
  })
}

export type { LenderKycVerificationState }

export const useLenderKycVerificationState = (
  enabled: boolean,
): LenderKycVerificationState | undefined => {
  const { address } = useAccount()
  const { chainId } = useSelectedNetwork()
  const isActive = useLenderKycEntryAvailable() && enabled
  const status = useLenderKycWalletStatus(
    isActive ? address : undefined,
    chainId,
  )
  const membership = useLenderKycListMembership(
    isActive ? address : undefined,
    chainId,
    status.data?.hasSigned === true,
  )

  if (!isActive) return undefined
  if (membership.data) return "verified"
  if (membership.isLoading) return undefined
  if (status.data) return status.data.hasSigned ? "pending" : "notStarted"
  return status.isError ? "notStarted" : undefined
}

export const useLenderKycTermsOutdated = (enabled: boolean) => {
  const { address } = useAccount()
  const { chainId } = useSelectedNetwork()
  const isActive = useLenderKycEntryAvailable() && enabled
  const status = useLenderKycWalletStatus(
    isActive ? address : undefined,
    chainId,
  )

  if (!isActive) return false
  if (status.isLoading) return undefined
  return isLenderKycTermsOutdated(status.data)
}

export const useSignLenderKyc = () => {
  const signer = useEthersSigner()
  const safeSigning = useSafeMessageSigning()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (
      input: SignLenderKycInput,
    ): Promise<SignLenderKycResult> => {
      if (!signer) throw Error("No signer")
      if (signer.chainId !== input.chainId) {
        throw Error("Wallet network does not match signing network")
      }

      const address = input.address.toLowerCase()
      const details = input.kind === "details" ? input.details : undefined
      const detailsKey = details
        ? JSON.stringify(normalizeLenderKycDetails(details))
        : ""
      const matchesAttempt = (context?: PendingContext) =>
        context?.kind === input.kind &&
        context?.detailsKey === detailsKey &&
        typeof context?.nonce === "string" &&
        typeof context?.secret === "string" &&
        !!parsePendingTerms(context)

      const isStillRelevant = () =>
        !input.isStillRelevant || input.isStillRelevant()

      const attempt = async (
        allowResume: boolean,
      ): Promise<SignLenderKycResult> => {
        const pendingRecord =
          allowResume && safeSigning.safeConnected
            ? safeSigning
                .getPendingForFlow("lender-kyc", input.address, input.chainId)
                .find(
                  (record) =>
                    record.status !== "failed" &&
                    (!record.expiresAt || record.expiresAt > Date.now()) &&
                    matchesAttempt(record.context),
                )
            : undefined
        const pendingContext = pendingRecord?.context
        const pendingTerms = parsePendingTerms(pendingContext)
        const { nonce, secret, terms } =
          pendingContext && pendingTerms
            ? {
                nonce: String(pendingContext.nonce),
                secret: String(pendingContext.secret),
                terms: pendingTerms,
              }
            : await issueNonce(address, input.chainId)
        const timeSigned = Date.now() + serverClockOffsetMs

        const signed = await safeSigning.signMessage({
          flow: "lender-kyc",
          address: input.address,
          chainId: input.chainId,
          timeSigned,
          expiresAt: timeSigned + LENDER_KYC_SIGNATURE_MAX_AGE_MS,
          context: {
            nonce,
            secret,
            kind: input.kind,
            detailsKey,
            termsVersion: terms.version,
            termsHash: terms.plaintextSha256,
          },
          canResumePending: allowResume ? matchesAttempt : () => false,
          isStillRelevant: input.isStillRelevant,
          buildMessage: (time, context) =>
            buildLenderKycMessage({
              kind: input.kind,
              address,
              chainId: input.chainId,
              nonce: String(context?.nonce ?? nonce),
              timeSigned: time,
              terms: parsePendingTerms(context) ?? terms,
              details,
            }),
        })
        const signedNonce = String(signed.context?.nonce ?? nonce)
        const signedSecret = String(signed.context?.secret ?? secret)

        if (!isStillRelevant()) {
          throw Error("Signing request was discarded")
        }

        if (!safeSigning.safeConnected && signed.signature === "0x") {
          throw Error("Wallet returned an empty signature")
        }

        safeSigning.markSubmitting(signed.pendingSafeMessageId)
        try {
          const payload = {
            address,
            chainId: input.chainId,
            nonce: signedNonce,
            secret: signedSecret,
            timeSigned: signed.timeSigned,
            signature: signed.signature,
          }
          const response: SignLenderKycResult =
            input.kind === "details"
              ? {
                  kind: "details",
                  result: await lenderKycApi.submitDetails(
                    payload,
                    input.details,
                  ),
                }
              : {
                  kind: "ownership",
                  profile: await lenderKycApi.confirmOwnership(payload),
                }
          safeSigning.markCompleted(signed.pendingSafeMessageId)
          safeSigning
            .getPendingForFlow("lender-kyc", input.address, input.chainId)
            .forEach((record) => safeSigning.markCompleted(record.id))
          return response
        } catch (error) {
          if (!isLenderKycNonceConsumed(error)) {
            safeSigning.markSubmissionFailed(signed.pendingSafeMessageId, error)
            throw error
          }
          safeSigning.markCompleted(signed.pendingSafeMessageId)
          if (!pendingRecord) throw error
          if (pendingRecord.id !== signed.pendingSafeMessageId) {
            safeSigning.markCompleted(pendingRecord.id)
          }
          if (isStillRelevant()) return attempt(false)
          throw error
        }
      }

      return attempt(true)
    },
    onSuccess: (_result, input) => {
      queryClient.invalidateQueries({
        queryKey: QueryKeys.LenderKyc.GET_WALLET_STATUS(
          input.chainId,
          input.address,
        ),
      })
    },
  })
}

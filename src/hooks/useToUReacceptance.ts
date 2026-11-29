"use client"

import { useEffect } from "react"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { isSupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { useAccount } from "wagmi"

import { ServiceAgreementPartyInput } from "@/app/api/service-agreement/interface"
import { toastError, toastRequest, toastSuccess } from "@/components/Toasts"
import { useCurrentServiceAgreement } from "@/hooks/useCurrentServiceAgreement"
import { useEthersSigner } from "@/hooks/useEthersSigner"
import { useSafeMessageSigning } from "@/hooks/useSafeMessageSigning"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useAppSelector } from "@/store/hooks"
import { isTerminalClientError } from "@/utils/httpStatus"
import {
  buildServiceAgreementDeclineMessage,
  buildServiceAgreementMessage,
  normalizeServiceAgreementDeclineReason,
  SERVICE_AGREEMENT_TIME_SIGNED_MAX_AGE_MS,
} from "@/utils/serviceAgreementMessage"
import { invalidateToUQueries } from "@/utils/serviceAgreementQueries"

export const TOU_PARTY_QUERY_KEY = "tou-party"

export type AccountToUParty = {
  party: ServiceAgreementPartyInput
  organizationName?: string
}

/// The active app side determines the signing capacity. Borrower signing also
/// loads the organization name required by its signed message; it never falls
/// back to Lender merely because the profile is missing or failed to load.
export const useAccountToUParty = (party: ServiceAgreementPartyInput) => {
  const { address } = useAccount()
  const { chainId } = useSelectedNetwork()
  return useQuery<AccountToUParty>({
    queryKey: [TOU_PARTY_QUERY_KEY, address, chainId, party],
    enabled:
      !!address && typeof chainId === "number" && isSupportedChainId(chainId),
    queryFn: async () => {
      if (party === "Lender") return { party }
      const res = await fetch(
        `/api/profiles/${address?.toLowerCase()}?chainId=${chainId}`,
        { cache: "no-store" },
      )
      if (res.status === 404) throw Error(`Borrower profile not found`)
      if (!res.ok) throw Error(`Failed to load borrower profile`)
      const { profile } = (await res.json()) as {
        profile: { name?: string } | null
      }
      if (!profile?.name) throw Error(`Borrower profile has no name`)
      return { party, organizationName: profile.name }
    },
  })
}

const refreshToUSigningContext = async (
  currentAgreement: ReturnType<typeof useCurrentServiceAgreement>,
  partyQuery: ReturnType<typeof useAccountToUParty>,
) => {
  try {
    // An open tab can retain the previous version or borrower name. Use the
    // refetch results directly; this render's cached data may still be old.
    const [agreement, accountParty] = await Promise.all([
      currentAgreement.refetch({ throwOnError: true }),
      partyQuery.refetch({ throwOnError: true }),
    ])
    if (!agreement.data || !accountParty.data) {
      throw Error("Terms of Use signing details could not be loaded")
    }
    return { agreement: agreement.data, ...accountParty.data }
  } catch (error) {
    toastError("Unable to refresh Terms of Use. Please try again.")
    throw error
  }
}

/// Accept the CURRENT ToU version (re-acceptance path, both parties).
export const useAcceptToU = (agreementParty: ServiceAgreementPartyInput) => {
  const { t } = useTranslation()
  const { address } = useAccount()
  const { chainId: selectedChainId } = useSelectedNetwork()
  const client = useQueryClient()
  const currentAgreement = useCurrentServiceAgreement()
  const partyQuery = useAccountToUParty(agreementParty)
  const signer = useEthersSigner()
  const safeSigning = useSafeMessageSigning()
  const pendingSafeMessages = useAppSelector(
    (state) => state.pendingSafeMessages.records,
  )

  useEffect(() => {
    if (!address || !currentAgreement.data || !partyQuery.data) return
    const { party, organizationName } = partyQuery.data
    Object.values(pendingSafeMessages)
      .filter(
        (record) =>
          record.flow === "tou-accept" &&
          record.address === address.toLowerCase() &&
          record.chainId === selectedChainId &&
          record.status !== "failed",
      )
      .filter(
        (record) =>
          record.context?.party === party &&
          buildServiceAgreementMessage({
            acknowledgementText: currentAgreement.data.acknowledgementText,
            timeSigned: record.timeSigned,
            chainId: selectedChainId,
            organizationName,
          }) !== record.message,
      )
      .forEach((record) => safeSigning.markCompleted(record.id))
  }, [
    address,
    currentAgreement.data,
    partyQuery.data,
    pendingSafeMessages,
    safeSigning,
    selectedChainId,
  ])

  const mutation = useMutation({
    mutationFn: async () => {
      if (!signer) throw Error(`No signer`)
      if (!address) throw Error(`No address`)
      if (!currentAgreement.data) throw Error(`Current Terms of Use not loaded`)
      if (!partyQuery.data) throw Error(`Account role not loaded`)
      if (signer.chainId !== selectedChainId) throw Error(`Wrong network`)
      const { agreement, party, organizationName } =
        await refreshToUSigningContext(currentAgreement, partyQuery)
      const timeSigned = Date.now()
      const signPromise = safeSigning.signMessage({
        flow: "tou-accept",
        address,
        chainId: selectedChainId,
        timeSigned,
        // Expire the pending Safe record exactly when the server would start
        // rejecting its embedded timeSigned, so a ceremony the co-signers
        // never complete discards itself instead of blocking re-acceptance
        // (and the ToU gate behind it) forever.
        expiresAt: timeSigned + SERVICE_AGREEMENT_TIME_SIGNED_MAX_AGE_MS,
        context: { party },
        canResumePending: (context) => context?.party === party,
        buildMessage: (effectiveTimeSigned) =>
          buildServiceAgreementMessage({
            acknowledgementText: agreement.acknowledgementText,
            timeSigned: effectiveTimeSigned,
            chainId: selectedChainId,
            organizationName,
          }),
      })
      const signed = safeSigning.safeConnected
        ? await signPromise
        : await toastRequest(signPromise, {
            pending: `Waiting For Signature...`,
            success: `Terms of Use signature ready!`,
            error: `Failed to sign Terms of Use!`,
          })
      safeSigning.markSubmitting(signed.pendingSafeMessageId)
      try {
        const response = await fetch(`/api/service-agreement/accept`, {
          method: "POST",
          body: JSON.stringify({
            address: address.toLowerCase(),
            chainId: selectedChainId,
            signature: signed.signature,
            timeSigned: signed.timeSigned,
            party,
          }),
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        })
        const result = await response.json()
        if (isTerminalClientError(response.status)) {
          safeSigning.markCompleted(signed.pendingSafeMessageId)
        }
        if (!result.success) throw Error(`Failed to submit signature`)
        safeSigning.markCompleted(signed.pendingSafeMessageId)
        toastSuccess(t("agreement.reacceptance.toasts.accepted"))
      } catch (error) {
        safeSigning.markSubmissionFailed(signed.pendingSafeMessageId, error)
        toastError(t("agreement.reacceptance.toasts.submitFailed"))
        throw error
      }
    },
    onSuccess: () => invalidateToUQueries(client, selectedChainId, address),
    onError(error) {
      console.log(error)
    },
  })

  return {
    ...mutation,
    party: partyQuery.data,
    // A failed refresh must remain retryable; signing always refetches first.
    isReady:
      !!currentAgreement.data &&
      !!partyQuery.data &&
      !!signer &&
      signer.chainId === selectedChainId &&
      !!address,
  }
}

/// Decline the CURRENT ToU version - wallet-signs an unambiguous refusal
/// message (never confusable with an acceptance) and records it.
export const useDeclineToU = (agreementParty: ServiceAgreementPartyInput) => {
  const { t } = useTranslation()
  const { address } = useAccount()
  const { chainId: selectedChainId } = useSelectedNetwork()
  const client = useQueryClient()
  const currentAgreement = useCurrentServiceAgreement()
  const partyQuery = useAccountToUParty(agreementParty)
  const signer = useEthersSigner()
  const safeSigning = useSafeMessageSigning()
  const pendingSafeMessages = useAppSelector(
    (state) => state.pendingSafeMessages.records,
  )

  useEffect(() => {
    if (!address || !currentAgreement.data || !partyQuery.data) return
    const { party, organizationName } = partyQuery.data
    Object.values(pendingSafeMessages)
      .filter(
        (record) =>
          record.flow === "tou-decline" &&
          record.address === address.toLowerCase() &&
          record.chainId === selectedChainId &&
          record.status !== "failed",
      )
      .filter(
        (record) =>
          record.context?.party === party &&
          buildServiceAgreementDeclineMessage({
            version: currentAgreement.data.version,
            plaintextSha256: currentAgreement.data.plaintextSha256,
            timeSigned: record.timeSigned,
            chainId: selectedChainId,
            party,
            organizationName,
            reason: String(record.context?.reason ?? ""),
          }) !== record.message,
      )
      .forEach((record) => safeSigning.markCompleted(record.id))
  }, [
    address,
    currentAgreement.data,
    partyQuery.data,
    pendingSafeMessages,
    safeSigning,
    selectedChainId,
  ])

  const pendingReason = (() => {
    if (!address || !currentAgreement.data || !partyQuery.data) return undefined
    const { party, organizationName } = partyQuery.data
    const matching = Object.values(pendingSafeMessages)
      .filter(
        (record) =>
          record.flow === "tou-decline" &&
          record.address === address.toLowerCase() &&
          record.chainId === selectedChainId &&
          record.status !== "failed" &&
          record.context?.party === party &&
          typeof record.context?.reason === "string",
      )
      .sort((a, b) => b.createdAt - a.createdAt)
      .find(
        (record) =>
          buildServiceAgreementDeclineMessage({
            version: currentAgreement.data.version,
            plaintextSha256: currentAgreement.data.plaintextSha256,
            timeSigned: record.timeSigned,
            chainId: selectedChainId,
            party,
            organizationName,
            reason: String(record.context?.reason),
          }) === record.message,
      )
    return matching ? String(matching.context?.reason ?? "") : undefined
  })()

  const mutation = useMutation({
    mutationFn: async ({ reason }: { reason?: string }) => {
      if (!signer) throw Error(`No signer`)
      if (!address) throw Error(`No address`)
      if (!currentAgreement.data) throw Error(`Current Terms of Use not loaded`)
      if (!partyQuery.data) throw Error(`Account role not loaded`)
      if (signer.chainId !== selectedChainId) throw Error(`Wrong network`)
      const { agreement, party, organizationName } =
        await refreshToUSigningContext(currentAgreement, partyQuery)
      const reasonToSign = normalizeServiceAgreementDeclineReason(reason)
      Object.values(pendingSafeMessages)
        .filter(
          (record) =>
            record.flow === "tou-decline" &&
            record.address === address.toLowerCase() &&
            record.chainId === selectedChainId &&
            record.context?.party === party &&
            String(record.context?.reason ?? "") !== (reasonToSign ?? ""),
        )
        .forEach((record) => safeSigning.markCompleted(record.id))
      const timeSigned = Date.now()
      const signPromise = safeSigning.signMessage({
        flow: "tou-decline",
        address,
        chainId: selectedChainId,
        timeSigned,
        // Same window as the decline endpoint enforces on the embedded
        // timeSigned - a ceremony that outlives it can only ever be a 400.
        expiresAt: timeSigned + SERVICE_AGREEMENT_TIME_SIGNED_MAX_AGE_MS,
        context: { party, reason: reasonToSign ?? "" },
        canResumePending: (context) =>
          context?.party === party &&
          String(context?.reason ?? "") === (reasonToSign ?? ""),
        buildMessage: (effectiveTimeSigned, context) =>
          buildServiceAgreementDeclineMessage({
            version: agreement.version,
            plaintextSha256: agreement.plaintextSha256,
            timeSigned: effectiveTimeSigned,
            chainId: selectedChainId,
            party,
            organizationName,
            reason: normalizeServiceAgreementDeclineReason(
              String(context?.reason ?? reasonToSign ?? ""),
            ),
          }),
      })
      const signed = safeSigning.safeConnected
        ? await signPromise
        : await toastRequest(signPromise, {
            pending: `Waiting For Signature...`,
            success: `Terms of Use decline signature ready.`,
            error: `Failed to sign the decline message!`,
          })
      safeSigning.markSubmitting(signed.pendingSafeMessageId)
      const signedReason = normalizeServiceAgreementDeclineReason(
        String(signed.context?.reason ?? reasonToSign ?? ""),
      )
      try {
        const response = await fetch(`/api/service-agreement/decline`, {
          method: "POST",
          body: JSON.stringify({
            address: address.toLowerCase(),
            chainId: selectedChainId,
            signature: signed.signature,
            timeSigned: signed.timeSigned,
            party,
            ...(signedReason ? { reason: signedReason } : {}),
          }),
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        })
        const result = await response.json()
        if (isTerminalClientError(response.status)) {
          safeSigning.markCompleted(signed.pendingSafeMessageId)
        }
        if (!result.success) throw Error(`Failed to submit decline`)
        safeSigning.markCompleted(signed.pendingSafeMessageId)
        toastSuccess(t("agreement.reacceptance.toasts.declined"))
      } catch (error) {
        safeSigning.markSubmissionFailed(signed.pendingSafeMessageId, error)
        toastError(t("agreement.reacceptance.toasts.declineFailed"))
        throw error
      }
    },
    onSuccess: () => invalidateToUQueries(client, selectedChainId, address),
    onError(error) {
      console.log(error)
    },
  })

  return {
    ...mutation,
    party: partyQuery.data,
    pendingReason,
    isReady:
      !!currentAgreement.data &&
      !!partyQuery.data &&
      !!signer &&
      signer.chainId === selectedChainId &&
      !!address,
  }
}

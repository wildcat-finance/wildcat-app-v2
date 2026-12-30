import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useQueryClient } from "@tanstack/react-query"

import {
  isLenderKycTermsOutdated,
  SignLenderKycResult,
  useLenderKycWalletStatus,
  usePendingSafeLenderKycDetails,
  useSignLenderKyc,
} from "@/app/[locale]/lender/hooks/useLenderKyc"
import { QueryKeys } from "@/config/query-keys"
import { EXTERNAL_LINKS } from "@/constants/external-links"
import {
  isLenderKycUnavailable,
  isLenderKycWalletMismatch,
  lenderKycApi,
} from "@/lib/lenderKyc/apiClient"
import { LenderKycOutcome, LenderKycWalletStatus } from "@/lib/lenderKyc/types"
import {
  areLenderKycDetailsEqual,
  isLenderKycDetailsEmpty,
  LenderKycDetails,
} from "@/utils/lenderKycMessage"
import { classifyWalletSignError } from "@/utils/walletErrors"

import {
  EMPTY_LENDER_KYC_DETAILS,
  LenderKycFieldErrors,
  validateLenderKycDetails,
} from "./validation"

export type LenderKycDialogMode = "new" | "returning"

export type LenderKycSignError = "declined" | "walletMismatch" | "failed"

type FieldName = keyof LenderKycFieldErrors

const hasSignedWithoutDetails = (status: LenderKycWalletStatus) =>
  status.hasSigned &&
  !status.hasSavedRecord &&
  !isLenderKycTermsOutdated(status)

export const useLenderKycDialogState = ({
  open,
  address,
  chainId,
}: {
  open: boolean
  address: string | undefined
  chainId: number
}) => {
  const { data: walletStatus } = useLenderKycWalletStatus(address, chainId)
  const signMutation = useSignLenderKyc()
  const queryClient = useQueryClient()
  // Through the shared query cache, so the sidebar dot and the dialog's
  // terms notice read the same answer the dialog acts on.
  const fetchWalletStatus = useCallback(
    (wallet: string, network: number) =>
      queryClient.fetchQuery({
        queryKey: QueryKeys.LenderKyc.GET_WALLET_STATUS(network, wallet),
        queryFn: () => lenderKycApi.getWalletStatus(wallet, network),
        retry: false,
      }),
    [queryClient],
  )
  const { reset: resetSign } = signMutation
  const findPendingSafeDetails = usePendingSafeLenderKycDetails()
  const findPendingSafeDetailsRef = useRef(findPendingSafeDetails)

  useEffect(() => {
    findPendingSafeDetailsRef.current = findPendingSafeDetails
  }, [findPendingSafeDetails])

  const [isReady, setIsReady] = useState(false)
  const [isCheckingStatus, setIsCheckingStatus] = useState(false)
  const [mode, setMode] = useState<LenderKycDialogMode>("new")
  const [details, setDetails] = useState<LenderKycDetails>(
    EMPTY_LENDER_KYC_DETAILS,
  )
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>(
    {},
  )
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [verifiedDetails, setVerifiedDetails] =
    useState<LenderKycDetails | null>(null)
  const [savedAt, setSavedAt] = useState<string>()
  const [lastOutcome, setLastOutcome] = useState<LenderKycOutcome>()
  const [isEditing, setIsEditing] = useState(false)
  const [signError, setSignError] = useState<LenderKycSignError | null>(null)
  const [isUnavailable, setIsUnavailable] = useState(false)
  const [mismatchSigner, setMismatchSigner] = useState<string | null>(null)
  const [showInvalid, setShowInvalid] = useState(false)
  const [pendingSafeDetails, setPendingSafeDetails] =
    useState<LenderKycDetails | null>(null)

  const sessionRef = useRef(0)
  const statusKnownRef = useRef(false)

  const resetForm = useCallback(() => {
    setMode("new")
    setDetails(EMPTY_LENDER_KYC_DETAILS)
    setTouched({})
    setTermsAccepted(false)
    setVerifiedDetails(null)
    setSavedAt(undefined)
    setLastOutcome(undefined)
    setIsEditing(false)
    setSignError(null)
    setIsUnavailable(false)
    setMismatchSigner(null)
    setShowInvalid(false)
    setPendingSafeDetails(null)
    resetSign()
  }, [resetSign])

  const restoreSignedWithoutDetails = useCallback(() => {
    setDetails(EMPTY_LENDER_KYC_DETAILS)
    setVerifiedDetails(EMPTY_LENDER_KYC_DETAILS)
    setTermsAccepted(true)
    setLastOutcome("skipped")
  }, [])

  useEffect(() => {
    if (!open || !address) return undefined

    sessionRef.current += 1
    const session = sessionRef.current
    statusKnownRef.current = false
    setIsReady(false)
    setIsCheckingStatus(false)
    resetForm()

    const showWalletStatus = (status?: LenderKycWalletStatus) => {
      const pending =
        status && !status.hasSavedRecord
          ? findPendingSafeDetailsRef.current(address, chainId)
          : undefined
      if (
        status &&
        hasSignedWithoutDetails(status) &&
        (!pending || isLenderKycDetailsEmpty(pending))
      ) {
        restoreSignedWithoutDetails()
      } else if (pending) {
        setPendingSafeDetails(pending)
        setDetails(pending)
        setTermsAccepted(true)
      }
      statusKnownRef.current = !!status
      setMode(status?.hasSavedRecord ? "returning" : "new")
      setIsReady(true)
    }

    fetchWalletStatus(address, chainId).then(
      (status) => {
        if (session !== sessionRef.current) return
        showWalletStatus(status)
      },
      (error) => {
        if (session !== sessionRef.current) return
        if (isLenderKycUnavailable(error)) setIsUnavailable(true)
        showWalletStatus()
      },
    )

    return () => {
      sessionRef.current += 1
    }
  }, [
    open,
    address,
    chainId,
    resetForm,
    fetchWalletStatus,
    restoreSignedWithoutDetails,
  ])

  const fieldErrors = useMemo(
    () => validateLenderKycDetails(details),
    [details],
  )
  const hasFieldErrors = Object.keys(fieldErrors).length > 0

  const isLoading = !isReady
  const isSigning = signMutation.isPending || isCheckingStatus
  const hasUpdatedTerms = isLenderKycTermsOutdated(walletStatus)
  const isReturningLocked = mode === "returning" && !verifiedDetails
  const isDirty =
    !!verifiedDetails && !areLenderKycDetailsEqual(details, verifiedDetails)
  const canContinue = !!verifiedDetails && !isDirty && !isSigning
  const fieldsReadOnly = !!verifiedDetails && !isEditing
  const resumesSafeRequest =
    !!pendingSafeDetails &&
    mode === "new" &&
    !verifiedDetails &&
    !isSigning &&
    areLenderKycDetailsEqual(details, pendingSafeDetails)
  const visibleFieldErrors = useMemo(() => {
    const visible: LenderKycFieldErrors = {}
    ;(Object.keys(fieldErrors) as FieldName[]).forEach((field) => {
      if (showInvalid || touched[field]) visible[field] = fieldErrors[field]
    })
    return visible
  }, [fieldErrors, showInvalid, touched])
  const hasVisibleFieldErrors = Object.keys(visibleFieldErrors).length > 0

  const canSign =
    !isUnavailable &&
    !isLoading &&
    !isSigning &&
    !canContinue &&
    (isReturningLocked || termsAccepted) &&
    !hasVisibleFieldErrors

  const updateField = useCallback(
    <K extends keyof LenderKycDetails>(
      field: K,
      value: LenderKycDetails[K],
    ) => {
      setDetails((previous) => ({ ...previous, [field]: value }))
      setSignError(null)
    },
    [],
  )

  const touchField = useCallback((field: FieldName) => {
    setTouched((previous) => ({ ...previous, [field]: true }))
  }, [])

  const applySignResult = useCallback((result: SignLenderKycResult) => {
    if (result.kind === "ownership") {
      setDetails(result.profile.details)
      setVerifiedDetails(result.profile.details)
      setSavedAt(result.profile.savedAt)
      setTermsAccepted(true)
      setLastOutcome("unchanged")
    } else {
      setDetails(result.result.profile.details)
      setVerifiedDetails(result.result.profile.details)
      setSavedAt(result.result.profile.savedAt)
      setLastOutcome(result.result.outcome)
    }
    setIsEditing(false)
    setShowInvalid(false)
    setSignError(null)
  }, [])

  const refreshPendingSafeDetails = useCallback(() => {
    if (address) {
      setPendingSafeDetails(
        findPendingSafeDetailsRef.current(address, chainId) ?? null,
      )
    }
  }, [address, chainId])

  const sign = useCallback(async () => {
    if (!open || !address || !isReady || isCheckingStatus) return
    if (hasFieldErrors) {
      setShowInvalid(true)
      return
    }
    setSignError(null)
    const session = sessionRef.current
    const isStillRelevant = () => session === sessionRef.current
    if (mode === "new" && !verifiedDetails && !statusKnownRef.current) {
      setIsCheckingStatus(true)
      let status: LenderKycWalletStatus
      try {
        status = await fetchWalletStatus(address, chainId)
      } catch (error) {
        if (isStillRelevant()) {
          setIsCheckingStatus(false)
          if (isLenderKycUnavailable(error)) setIsUnavailable(true)
          else setSignError("failed")
        }
        return
      }
      if (!isStillRelevant()) return
      setIsCheckingStatus(false)
      statusKnownRef.current = true
      if (status.hasSavedRecord) {
        setMode("returning")
        setDetails(EMPTY_LENDER_KYC_DETAILS)
        setTouched({})
        setShowInvalid(false)
        return
      }
      if (hasSignedWithoutDetails(status) && isLenderKycDetailsEmpty(details)) {
        restoreSignedWithoutDetails()
        return
      }
    }
    refreshPendingSafeDetails()
    try {
      const result = await signMutation.mutateAsync(
        isReturningLocked
          ? {
              kind: "ownership",
              acceptsTerms: hasUpdatedTerms,
              address,
              chainId,
              isStillRelevant,
            }
          : {
              kind: "details",
              address,
              chainId,
              details,
              isStillRelevant,
            },
      )
      if (session !== sessionRef.current) return
      applySignResult(result)
    } catch (error) {
      if (session !== sessionRef.current) return
      refreshPendingSafeDetails()
      if (isLenderKycUnavailable(error)) {
        setIsUnavailable(true)
        return
      }
      if (isLenderKycWalletMismatch(error)) {
        setMismatchSigner(error.signer ?? null)
        setSignError("walletMismatch")
        return
      }
      const kind = classifyWalletSignError(error)
      if (kind === "unknown") {
        setSignError("failed")
        return
      }
      setMismatchSigner(null)
      setSignError(kind)
    }
  }, [
    open,
    address,
    isReady,
    isCheckingStatus,
    hasFieldErrors,
    mode,
    verifiedDetails,
    signMutation,
    isReturningLocked,
    hasUpdatedTerms,
    chainId,
    details,
    applySignResult,
    refreshPendingSafeDetails,
    fetchWalletStatus,
    restoreSignedWithoutDetails,
  ])

  const continueToSoma = useCallback(() => {
    if (!canContinue) return
    window.open(EXTERNAL_LINKS.SOMA_FINANCE, "_blank", "noopener,noreferrer")
  }, [canContinue])

  const startEditing = useCallback(() => {
    setIsEditing(true)
  }, [])

  return {
    mode,
    details,
    termsAccepted,
    setTermsAccepted,
    savedAt,
    lastOutcome,
    signError,
    isUnavailable,
    mismatchSigner,
    fieldErrors: visibleFieldErrors,
    showInvalidNotice: hasVisibleFieldErrors && !isReturningLocked,
    isLoading,
    isSigning,
    isReturningLocked,
    isDirty,
    isEditing,
    canContinue,
    canSign,
    fieldsReadOnly,
    resumesSafeRequest,
    isVerified: !!verifiedDetails,
    updateField,
    touchField,
    sign,
    continueToSoma,
    startEditing,
  }
}

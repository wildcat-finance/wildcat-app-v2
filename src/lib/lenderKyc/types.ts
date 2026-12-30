import { LenderKycDetails } from "@/utils/lenderKycMessage"

export type LenderKycOutcome = "submitted" | "updated" | "unchanged" | "skipped"

export type LenderKycVerificationState = "notStarted" | "pending" | "verified"

export type LenderKycSavedProfile = {
  details: LenderKycDetails
  savedAt: string
}

/// What a signed message pins: the terms version and the SHA-256 of its text.
export type LenderKycTermsRef = {
  version: string
  plaintextSha256: string
}

export type LenderKycTermsSummary = LenderKycTermsRef & {
  label: string
  effectiveDate: string
}

export type LenderKycTermsContent = LenderKycTermsSummary & {
  plaintext: string
}

export type LenderKycWalletStatus = {
  hasSavedRecord: boolean
  hasSigned: boolean
  /// Terms of the wallet's latest signature on this chain; null before signing.
  acceptedTerms: LenderKycTermsSummary | null
  currentTerms: LenderKycTermsSummary
}

export type LenderKycIssuedNonce = {
  nonce: string
  secret: string
  issuedAt: string
  expiresAt: string
  terms: LenderKycTermsRef
}

export type LenderKycSignedPayload = {
  address: string
  chainId: number
  nonce: string
  secret: string
  timeSigned: number
  signature: string
}

export type LenderKycDetailsResult = {
  outcome: LenderKycOutcome
  profile: LenderKycSavedProfile
}

export type LenderKycWalletRow = {
  address: string
  chainId: number
  firstSignedAt: string
  lastSignedAt: string
  /// Label of the terms version the wallet's latest signature accepted.
  termsLabel: string
  details?: LenderKycDetails
  detailsUnreadable?: boolean
}

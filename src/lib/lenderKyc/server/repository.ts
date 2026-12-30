import { randomBytes, randomUUID } from "crypto"

import { sortLenderTypes } from "@/config/lender-kyc"
import {
  areLenderKycDetailsEqual,
  isLenderKycDetailsEmpty,
  LenderKycDetails,
  LenderKycMessageKind,
  normalizeLenderKycDetails,
} from "@/utils/lenderKycMessage"
import {
  LenderKycProfileRevision as DbLenderKycProfileRevision,
  LenderKycSignatureKind,
  Prisma,
  PrismaClient,
} from "@prisma-ops/client"

import { decryptLenderKycField, encryptLenderKycField } from "./crypto"
import {
  LenderKycDetailsResult,
  LenderKycOutcome,
  LenderKycSavedProfile,
  LenderKycTermsContent,
  LenderKycTermsRef,
  LenderKycTermsSummary,
  LenderKycWalletRow,
  LenderKycWalletStatus,
} from "../types"

export type LenderKycCurrentTerms = LenderKycTermsSummary & { id: number }

export type LenderKycNonceRecord = {
  nonce: string
  chainId: number
  address: string
  secretHash: string
  issuedAt: Date
  expiresAt: Date
  usedAt: Date | null
  termsId: number
  /// The terms version current when the nonce was issued: the one signed.
  terms: LenderKycTermsRef
}

export type LenderKycSignedRecord = {
  messageKind: LenderKycMessageKind
  chainId: number
  address: string
  signer: string
  signatureKind: LenderKycSignatureKind
  blockNumber: number | null
  nonce: string
  timeSigned: Date
  signature: string
  signedMessage: string
  termsId: number
}

export type LenderKycStoredSignature = {
  messageKind: LenderKycMessageKind
  outcome: LenderKycOutcome
  chainId: number
  address: string
  signature: string
  signedMessage: string
  createdAt: Date
}

const CONFLICT_MESSAGES = {
  nonceConsumed: "Nonce already used",
  noSavedProfile: "No saved record for this wallet",
  termsNotAccepted: "This wallet has not accepted these terms",
}

export class LenderKycConflictError extends Error {
  constructor(readonly reason: keyof typeof CONFLICT_MESSAGES) {
    super(CONFLICT_MESSAGES[reason])
  }
}

export type LenderKycRepository = {
  getCurrentTerms(): Promise<LenderKycCurrentTerms>
  getCurrentTermsContent(): Promise<LenderKycTermsContent>
  getWalletStatus(
    address: string,
    chainId: number,
  ): Promise<LenderKycWalletStatus>
  issueNonce(input: {
    address: string
    chainId: number
    secretHash: string
    expiresAt: Date
    termsId: number
  }): Promise<LenderKycNonceRecord>
  findNonce(nonce: string): Promise<LenderKycNonceRecord | undefined>
  findSignatureByNonce(
    nonce: string,
  ): Promise<LenderKycStoredSignature | undefined>
  getVisibleProfile(
    address: string,
    chainId: number,
  ): Promise<LenderKycSavedProfile | undefined>
  findProfileSavedAt(
    address: string,
    chainId: number,
    at: Date,
  ): Promise<Date | undefined>
  recordSignedDetails(
    signed: LenderKycSignedRecord,
    details: LenderKycDetails,
  ): Promise<LenderKycDetailsResult>
  recordOwnership(
    signed: LenderKycSignedRecord,
    acceptsTerms: boolean,
  ): Promise<LenderKycSavedProfile>
  listWalletRows(chainId: number): Promise<LenderKycWalletRow[]>
}

type Client = PrismaClient | Prisma.TransactionClient

const NONCE_PURGE_GRACE_MS = 60 * 60 * 1000

const TERMS_SUMMARY_SELECT = {
  id: true,
  version: true,
  label: true,
  plaintextSha256: true,
  effectiveDate: true,
} satisfies Prisma.LenderKycTermsSelect

type TermsSummaryRow = Prisma.LenderKycTermsGetPayload<{
  select: typeof TERMS_SUMMARY_SELECT
}>

const toTermsSummary = (row: TermsSummaryRow): LenderKycTermsSummary => ({
  version: row.version,
  label: row.label,
  plaintextSha256: row.plaintextSha256,
  effectiveDate: row.effectiveDate.toISOString(),
})

const NONCE_SELECT = {
  nonce: true,
  chainId: true,
  address: true,
  secretHash: true,
  issuedAt: true,
  expiresAt: true,
  usedAt: true,
  termsId: true,
  terms: { select: { version: true, plaintextSha256: true } },
} satisfies Prisma.LenderKycNonceSelect

const findCurrentTerms = async (client: Client) => {
  // The LenderKycTerms_one_current partial unique index allows at most one.
  const row = await client.lenderKycTerms.findFirst({
    where: { isCurrent: true },
    select: { ...TERMS_SUMMARY_SELECT, plaintext: true },
  })
  if (!row) {
    throw new Error(
      "No current LenderKycTerms - has the verification terms migration been applied?",
    )
  }
  return row
}

const toProfile = (row: DbLenderKycProfileRevision): LenderKycSavedProfile => ({
  details: {
    fullName: decryptLenderKycField("fullName", row.id, row.fullName),
    email: decryptLenderKycField("email", row.id, row.email),
    companyName: decryptLenderKycField("companyName", row.id, row.companyName),
    lenderTypes: sortLenderTypes(row.lenderTypes),
  },
  savedAt: row.savedAt.toISOString(),
})

const readRevisionDetails = (
  row: DbLenderKycProfileRevision,
): Pick<LenderKycWalletRow, "details" | "detailsUnreadable"> => {
  try {
    return { details: toProfile(row).details }
  } catch {
    return {
      detailsUnreadable: true,
      details: {
        fullName: "",
        email: "",
        companyName: "",
        lenderTypes: sortLenderTypes(row.lenderTypes),
      },
    }
  }
}

const findVisibleRevision = (
  client: Client,
  address: string,
  chainId: number,
) =>
  client.lenderKycProfileRevision.findFirst({
    where: { address, chainId },
    orderBy: { savedAt: "desc" },
  })

const lockWallet = (
  client: Prisma.TransactionClient,
  address: string,
  chainId: number,
) =>
  client.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`lender-kyc:${chainId}:${address}`}, 0))`

const nextSavedAt = (previous: Date | undefined) => {
  const now = new Date()
  return previous && previous.getTime() >= now.getTime()
    ? new Date(previous.getTime() + 1)
    : now
}

const burnNonce = async (
  client: Prisma.TransactionClient,
  nonce: string,
  now: Date,
) => {
  const { count } = await client.lenderKycNonce.updateMany({
    where: { nonce, usedAt: null },
    data: { usedAt: now },
  })
  if (count !== 1) throw new LenderKycConflictError("nonceConsumed")
}

const createSignature = (
  client: Prisma.TransactionClient,
  signed: LenderKycSignedRecord,
  outcome: LenderKycOutcome,
  now: Date,
) => {
  const id = randomUUID()
  return client.lenderKycSignature.create({
    data: {
      id,
      messageKind: signed.messageKind,
      outcome,
      chainId: signed.chainId,
      address: signed.address,
      signer: signed.signer,
      signatureKind: signed.signatureKind,
      blockNumber: signed.blockNumber,
      nonce: signed.nonce,
      timeSigned: signed.timeSigned,
      signature: encryptLenderKycField("signature", id, signed.signature),
      signedMessage: encryptLenderKycField(
        "signedMessage",
        id,
        signed.signedMessage,
      ),
      termsId: signed.termsId,
      createdAt: now,
    },
  })
}

export const createPrismaLenderKycRepository = (
  database: PrismaClient,
): LenderKycRepository => ({
  async getCurrentTerms() {
    const row = await findCurrentTerms(database)
    return { id: row.id, ...toTermsSummary(row) }
  },

  async getCurrentTermsContent() {
    const row = await findCurrentTerms(database)
    return { ...toTermsSummary(row), plaintext: row.plaintext }
  },

  async getWalletStatus(address, chainId) {
    const [revision, latestSignature, current] = await Promise.all([
      findVisibleRevision(database, address, chainId),
      database.lenderKycSignature.findFirst({
        where: { address, chainId },
        orderBy: { createdAt: "desc" },
        select: { terms: { select: TERMS_SUMMARY_SELECT } },
      }),
      findCurrentTerms(database),
    ])
    return {
      hasSavedRecord: !!revision,
      hasSigned: !!latestSignature,
      acceptedTerms: latestSignature
        ? toTermsSummary(latestSignature.terms)
        : null,
      currentTerms: toTermsSummary(current),
    }
  },

  async issueNonce({ address, chainId, secretHash, expiresAt, termsId }) {
    await database.lenderKycNonce.deleteMany({
      where: { expiresAt: { lt: new Date(Date.now() - NONCE_PURGE_GRACE_MS) } },
    })
    return database.lenderKycNonce.create({
      data: {
        nonce: randomBytes(16).toString("hex"),
        address,
        chainId,
        secretHash,
        expiresAt,
        termsId,
      },
      select: NONCE_SELECT,
    })
  },

  async findNonce(nonce) {
    const row = await database.lenderKycNonce.findUnique({
      where: { nonce },
      select: NONCE_SELECT,
    })
    return row ?? undefined
  },

  async findSignatureByNonce(nonce) {
    const row = await database.lenderKycSignature.findUnique({
      where: { nonce },
    })
    if (!row) return undefined
    return {
      messageKind: row.messageKind,
      outcome: row.outcome,
      chainId: row.chainId,
      address: row.address,
      signature: decryptLenderKycField("signature", row.id, row.signature),
      signedMessage: decryptLenderKycField(
        "signedMessage",
        row.id,
        row.signedMessage,
      ),
      createdAt: row.createdAt,
    }
  },

  async getVisibleProfile(address, chainId) {
    const revision = await findVisibleRevision(database, address, chainId)
    return revision ? toProfile(revision) : undefined
  },

  async findProfileSavedAt(address, chainId, at) {
    const revision = await database.lenderKycProfileRevision.findFirst({
      where: { address, chainId, savedAt: { lt: at } },
      orderBy: { savedAt: "desc" },
      select: { savedAt: true },
    })
    return revision?.savedAt
  },

  async recordSignedDetails(signed, details) {
    const normalized = normalizeLenderKycDetails(details)
    const isEmpty = isLenderKycDetailsEmpty(normalized)
    return database.$transaction(async (tx) => {
      await lockWallet(tx, signed.address, signed.chainId)
      const previousRevision = await findVisibleRevision(
        tx,
        signed.address,
        signed.chainId,
      )
      const now = nextSavedAt(previousRevision?.savedAt)
      await burnNonce(tx, signed.nonce, now)
      const previous = previousRevision
        ? toProfile(previousRevision)
        : undefined

      const isUnchanged =
        !!previous && areLenderKycDetailsEqual(previous.details, normalized)
      let outcome: LenderKycOutcome
      if (isUnchanged) {
        outcome = "unchanged"
      } else if (isEmpty) {
        outcome = "skipped"
      } else {
        outcome = previous ? "updated" : "submitted"
      }

      const signature = await createSignature(tx, signed, outcome, now)
      if (!isUnchanged && (!!previous || !isEmpty)) {
        const id = randomUUID()
        await tx.lenderKycProfileRevision.create({
          data: {
            id,
            chainId: signed.chainId,
            address: signed.address,
            signatureId: signature.id,
            fullName: encryptLenderKycField(
              "fullName",
              id,
              normalized.fullName,
            ),
            email: encryptLenderKycField("email", id, normalized.email),
            companyName: encryptLenderKycField(
              "companyName",
              id,
              normalized.companyName,
            ),
            lenderTypes: normalized.lenderTypes,
            savedAt: now,
          },
        })
      }

      return {
        outcome,
        profile: {
          details: normalized,
          savedAt:
            outcome === "unchanged" && previous
              ? previous.savedAt
              : now.toISOString(),
        },
      }
    })
  },

  async recordOwnership(signed, acceptsTerms) {
    return database.$transaction(async (tx) => {
      await lockWallet(tx, signed.address, signed.chainId)
      const now = new Date()
      const revision = await findVisibleRevision(
        tx,
        signed.address,
        signed.chainId,
      )
      if (!revision) throw new LenderKycConflictError("noSavedProfile")
      if (!acceptsTerms) {
        const latest = await tx.lenderKycSignature.findFirst({
          where: { address: signed.address, chainId: signed.chainId },
          orderBy: { createdAt: "desc" },
          select: { termsId: true },
        })
        if (latest?.termsId !== signed.termsId) {
          throw new LenderKycConflictError("termsNotAccepted")
        }
      }
      const profile = toProfile(revision)
      await burnNonce(tx, signed.nonce, now)
      await createSignature(tx, signed, "unchanged", now)
      return profile
    })
  },

  async listWalletRows(chainId) {
    const [signatures, revisions] = await Promise.all([
      database.lenderKycSignature.findMany({
        where: { chainId },
        select: {
          address: true,
          createdAt: true,
          terms: { select: { label: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      database.lenderKycProfileRevision.findMany({
        where: { chainId },
        orderBy: { savedAt: "desc" },
      }),
    ])
    const latestRevision = new Map<string, DbLenderKycProfileRevision>()
    revisions.forEach((revision) => {
      if (!latestRevision.has(revision.address)) {
        latestRevision.set(revision.address, revision)
      }
    })

    const rows = new Map<string, LenderKycWalletRow>()
    signatures.forEach((signature) => {
      const signedAt = signature.createdAt.toISOString()
      const row = rows.get(signature.address)
      if (row) {
        row.lastSignedAt = signedAt
        row.termsLabel = signature.terms.label
        return
      }
      const revision = latestRevision.get(signature.address)
      rows.set(signature.address, {
        address: signature.address,
        chainId,
        firstSignedAt: signedAt,
        lastSignedAt: signedAt,
        termsLabel: signature.terms.label,
        ...(revision ? readRevisionDetails(revision) : {}),
      })
    })

    return Array.from(rows.values()).sort((a, b) =>
      b.lastSignedAt.localeCompare(a.lastSignedAt),
    )
  },
})

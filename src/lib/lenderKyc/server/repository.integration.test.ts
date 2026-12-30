/** @jest-environment node */

// Opt in with a disposable ops database that has every prisma/ops migration
// applied. The test publishes and removes a terms version of its own:
// LENDER_KYC_TEST_DATABASE_URL=postgresql://... npx jest repository.integration

import { createHash, randomBytes } from "node:crypto"

import { PrismaClient } from "@prisma-ops/client"

import {
  createPrismaLenderKycRepository,
  LenderKycSignedRecord,
} from "./repository"

const databaseUrl = process.env.LENDER_KYC_TEST_DATABASE_URL
const describeWithDatabase = databaseUrl ? describe : describe.skip

const sha256 = (text: string) =>
  createHash("sha256").update(text, "utf8").digest("hex")

describeWithDatabase("lender KYC terms against Postgres", () => {
  const prisma = new PrismaClient({
    datasources: { db: { url: databaseUrl ?? "postgresql://invalid" } },
  })
  const repository = createPrismaLenderKycRepository(prisma)
  const address = `0x${randomBytes(20).toString("hex")}`
  const chainId = 1
  const testVersion = `verification-terms-test-${randomBytes(4).toString(
    "hex",
  )}`
  let originalCurrentId: number

  const issueSignature = async (
    messageKind: LenderKycSignedRecord["messageKind"],
  ) => {
    const nonce = await repository.issueNonce({
      address,
      chainId,
      secretHash: sha256("secret"),
      expiresAt: new Date(Date.now() + 60_000),
      termsId: (await repository.getCurrentTerms()).id,
    })
    const signed: LenderKycSignedRecord = {
      messageKind,
      chainId,
      address,
      signer: address,
      signatureKind: "ECDSA",
      blockNumber: null,
      nonce: nonce.nonce,
      timeSigned: new Date(),
      signature: "0x00",
      signedMessage: "test message",
      termsId: nonce.termsId,
    }
    return { nonce, signed }
  }

  const signDetails = async (fullName: string) => {
    const { nonce, signed } = await issueSignature("details")
    await repository.recordSignedDetails(signed, {
      fullName,
      email: "",
      companyName: "",
      lenderTypes: [],
    })
    return nonce
  }

  beforeAll(async () => {
    process.env.LENDER_KYC_ENCRYPTION_KEY = randomBytes(32).toString("base64")
    originalCurrentId = (await repository.getCurrentTerms()).id
  })

  afterAll(async () => {
    await prisma.lenderKycProfileRevision.deleteMany({ where: { address } })
    await prisma.lenderKycSignature.deleteMany({ where: { address } })
    await prisma.lenderKycNonce.deleteMany({ where: { address } })
    await prisma.$transaction([
      prisma.lenderKycTerms.updateMany({
        where: { isCurrent: true },
        data: { isCurrent: false },
      }),
      prisma.lenderKycTerms.update({
        where: { id: originalCurrentId },
        data: { isCurrent: true },
      }),
    ])
    await prisma.lenderKycTerms.deleteMany({ where: { version: testVersion } })
    await prisma.$disconnect()
  })

  it("serves current terms whose fingerprint matches their text", async () => {
    const current = await repository.getCurrentTermsContent()
    expect(sha256(current.plaintext)).toBe(current.plaintextSha256)
  })

  it("binds each nonce to the terms current when it was issued", async () => {
    const current = await repository.getCurrentTerms()
    const nonce = await signDetails("Jane Doe")
    expect(nonce.terms).toEqual({
      version: current.version,
      plaintextSha256: current.plaintextSha256,
    })
    expect((await repository.findNonce(nonce.nonce))?.terms).toEqual(
      nonce.terms,
    )
  })

  it("loads a saved profile with ownership alone while the terms are current", async () => {
    await signDetails("Jane Doe")
    const { signed } = await issueSignature("ownership")
    const profile = await repository.recordOwnership(signed, false)
    expect(profile.details.fullName).toBe("Jane Doe")
    expect(await repository.findSignatureByNonce(signed.nonce)).toMatchObject({
      messageKind: "ownership",
      outcome: "unchanged",
    })
  })

  it("requires acceptance before loading a saved profile under newer terms", async () => {
    await signDetails("Jane Doe")
    const before = await repository.getWalletStatus(address, chainId)
    expect(before.hasSigned).toBe(true)
    expect(before.acceptedTerms?.version).toBe(before.currentTerms.version)

    const plaintext = `Test terms ${testVersion}\n`
    await prisma.$transaction([
      prisma.lenderKycTerms.updateMany({
        where: { isCurrent: true },
        data: { isCurrent: false },
      }),
      prisma.lenderKycTerms.create({
        data: {
          version: testVersion,
          label: "Test version",
          plaintext,
          plaintextSha256: sha256(plaintext),
          effectiveDate: new Date(),
          isCurrent: true,
        },
      }),
    ])

    const after = await repository.getWalletStatus(address, chainId)
    expect(after.acceptedTerms?.version).toBe(before.currentTerms.version)
    expect(after.currentTerms.version).toBe(testVersion)
    expect(await repository.getCurrentTermsContent()).toMatchObject({
      version: testVersion,
      plaintext,
    })

    const { signed } = await issueSignature("ownership")
    await expect(
      repository.recordOwnership(signed, false),
    ).rejects.toMatchObject({
      reason: "termsNotAccepted",
    })
    expect(await repository.findSignatureByNonce(signed.nonce)).toBeUndefined()
    expect((await repository.findNonce(signed.nonce))?.usedAt).toBeNull()
    const acceptance = await issueSignature("ownership")
    const profile = await repository.recordOwnership(acceptance.signed, true)
    expect(profile.details.fullName).toBe("Jane Doe")
    const resigned = await repository.getWalletStatus(address, chainId)
    expect(resigned.acceptedTerms?.version).toBe(testVersion)
    expect(
      (await repository.listWalletRows(chainId)).find(
        (row) => row.address === address,
      )?.termsLabel,
    ).toBe("Test version")
  })

  it("refuses to edit published terms text", async () => {
    await expect(
      prisma.lenderKycTerms.update({
        where: { version: testVersion },
        data: { plaintext: "changed", plaintextSha256: sha256("changed") },
      }),
    ).rejects.toThrow(/insert a new version instead of editing it/)
  })
})

import { buildLenderKycMessage } from "./lenderKycMessage"

const terms = {
  version: "verification-terms-placeholder-2026-11-30",
  plaintextSha256:
    "c4a3320e6455845e19c810470e5d94ff74f8223960545c137884556f8b5b7c49",
}

const base = {
  address: "0xF01D00E06Efe26272cAF01C79c71a46A8Ff22601",
  chainId: 1,
  nonce: "abc123",
  timeSigned: Date.UTC(2026, 10, 30, 12, 0, 0),
  terms,
}

describe("buildLenderKycMessage", () => {
  it("confirms ownership alone for previously accepted terms", () => {
    const message = buildLenderKycMessage({
      ...base,
      kind: "ownership",
      acceptsTerms: false,
    })
    expect(message.split("\n\n")[1]).toBe(
      "I confirm that I control this wallet.",
    )
    expect(message).toContain(`Terms version: ${terms.version}`)
    expect(message).toContain(`Terms hash: ${terms.plaintextSha256}`)
  })

  it("keeps the original acceptance statement for updated terms and older clients", () => {
    const legacy = buildLenderKycMessage({ ...base, kind: "ownership" })
    const updated = buildLenderKycMessage({
      ...base,
      kind: "ownership",
      acceptsTerms: true,
    })
    expect(updated).toBe(legacy)
    expect(updated.split("\n\n")[1]).toBe(
      "I confirm that I control this wallet. I accept the Wildcat Verification Terms named below and agree to be forwarded to SOMA.finance.",
    )
  })

  it("pins the terms version and the SHA-256 of their text", () => {
    const message = buildLenderKycMessage({ ...base, kind: "ownership" })
    expect(message).toContain(`Terms version: ${terms.version}`)
    expect(message).toContain(`Terms hash: ${terms.plaintextSha256}`)
  })

  it("changes when the terms change, so old signatures cannot pass as new", () => {
    const original = buildLenderKycMessage({ ...base, kind: "ownership" })
    const updated = buildLenderKycMessage({
      ...base,
      kind: "ownership",
      terms: { version: "verification-terms-v1", plaintextSha256: "ff" },
    })
    expect(updated).not.toBe(original)
  })

  it("keeps the details block for details signatures", () => {
    const message = buildLenderKycMessage({
      ...base,
      kind: "details",
      acceptsTerms: false,
      details: {
        fullName: "Jane Doe",
        email: "",
        companyName: "",
        lenderTypes: [],
      },
    })
    expect(message).toContain("I accept the Wildcat Verification Terms")
    expect(message).toContain("Full name: Jane Doe")
    expect(message).toContain("Email: Not provided")
    expect(message.indexOf("Full name:")).toBeLessThan(
      message.indexOf("Terms version:"),
    )
  })

  it("starts with the sign-in line for the lowercased wallet", () => {
    const message = buildLenderKycMessage({ ...base, kind: "ownership" })
    expect(message.split("\n").slice(0, 2)).toEqual([
      "app.wildcat.finance wants you to sign in with your Ethereum account:",
      base.address.toLowerCase(),
    ])
  })
})

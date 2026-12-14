import { assertSigningNetwork } from "./assertSigningNetwork"

describe("assertSigningNetwork", () => {
  it("throws a clear message when signer is missing and required", () => {
    expect(() =>
      assertSigningNetwork({
        targetChainId: 1,
        signer: undefined,
      }),
    ).toThrow(/Switch your wallet to Ethereum Mainnet/i)
  })

  it("throws a clear message when expectedChainId disagrees with targetChainId", () => {
    expect(() =>
      assertSigningNetwork({
        targetChainId: 1,
        expectedChainId: 9745,
        signer: { chainId: 9745 },
      }),
    ).toThrow(/requires Plasma.*Ethereum Mainnet/i)
  })

  it("throws a clear message when EOA signer chainId does not match targetChainId", () => {
    expect(() =>
      assertSigningNetwork({
        targetChainId: 9745,
        expectedChainId: 9745,
        signer: { chainId: 1 },
      }),
    ).toThrow(/Ethereum Mainnet.*Switch your wallet to Plasma/i)
  })

  it("throws a clear message when Safe chainId does not match targetChainId", () => {
    expect(() =>
      assertSigningNetwork({
        targetChainId: 9745,
        expectedChainId: 9745,
        signer: { chainId: 9745 },
        safeConnected: true,
        safeChainId: 1,
      }),
    ).toThrow(/Safe is connected to Ethereum Mainnet.*Safe on Plasma/i)
  })

  it("passes when EOA signer matches expected and target chainId", () => {
    expect(() =>
      assertSigningNetwork({
        targetChainId: 9745,
        expectedChainId: 9745,
        signer: { chainId: 9745 },
      }),
    ).not.toThrow()
  })

  it("passes when Safe chainId matches expected chainId without requiring EOA signer when requireSigner is false", () => {
    expect(() =>
      assertSigningNetwork({
        targetChainId: 9745,
        expectedChainId: 9745,
        safeConnected: true,
        safeChainId: 9745,
        requireSigner: false,
      }),
    ).not.toThrow()
  })

  it("throws when Safe chainId is missing", () => {
    expect(() =>
      assertSigningNetwork({
        targetChainId: 9745,
        expectedChainId: 9745,
        safeConnected: true,
        safeChainId: undefined,
        requireSigner: false,
      }),
    ).toThrow(/Open Wildcat from a Safe on Plasma/i)
  })

  it("throws when EOA signer chainId is missing", () => {
    expect(() =>
      assertSigningNetwork({
        targetChainId: 9745,
        expectedChainId: 9745,
        signer: {},
      }),
    ).toThrow(/Switch your wallet to Plasma/i)
  })
})

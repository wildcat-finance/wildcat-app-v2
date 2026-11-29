import { TextDecoder, TextEncoder } from "util"

process.env.SECRET_KEY ||= "wildcat-jest-secret"

if (!globalThis.TextEncoder) {
  Object.defineProperty(globalThis, "TextEncoder", {
    // Node's encoder creates arrays in the Node realm. viem checks the
    // output against the jsdom realm's Uint8Array when hashing calldata.
    value: class extends TextEncoder {
      encode(input?: string) { return new Uint8Array(super.encode(input)) }
    },
  })
}

if (!globalThis.TextDecoder) {
  Object.defineProperty(globalThis, "TextDecoder", {
    value: TextDecoder,
  })
}

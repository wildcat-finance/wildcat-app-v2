import {
  MarketAccount,
  Signer,
  SupportedChainId,
  Token,
} from "@wildcatfi/wildcat-sdk"

import { getLenderLoan, hasLenderPosition } from "./lenderPositions"

const MARKET = "0x00000000000000000000000000000000000000Aa"

const marketToken = new Token(
  SupportedChainId.Sepolia,
  MARKET,
  "Test Market Token",
  "tmUSDC",
  6,
  false,
  {} as unknown as Signer,
)

const makeAccount = ({
  direct,
  hasEverInteracted,
}: {
  direct: string
  hasEverInteracted: boolean
}) =>
  ({
    market: { address: MARKET },
    marketBalance: marketToken.parseAmount(direct),
    hasEverInteracted,
  }) as unknown as MarketAccount

describe("lender positions", () => {
  it("counts a market whose only position is wrapper shares", () => {
    const account = makeAccount({ direct: "0", hasEverInteracted: false })
    const positions = { [MARKET.toLowerCase()]: marketToken.parseAmount("5") }

    expect(hasLenderPosition(account, positions)).toBe(true)
    expect(getLenderLoan(account, positions)?.format()).toBe("5")
  })

  it("adds wrapped shares to the direct balance", () => {
    const account = makeAccount({ direct: "2.5", hasEverInteracted: true })
    const positions = { [MARKET.toLowerCase()]: marketToken.parseAmount("1") }

    expect(getLenderLoan(account, positions)?.format()).toBe("3.5")
  })

  it("keeps direct-only positions unchanged", () => {
    const account = makeAccount({ direct: "2.5", hasEverInteracted: true })

    expect(hasLenderPosition(account, {})).toBe(true)
    expect(getLenderLoan(account, {})).toBe(account.marketBalance)
  })

  it("leaves a market without any position out", () => {
    const account = makeAccount({ direct: "0", hasEverInteracted: false })

    expect(hasLenderPosition(account, {})).toBe(false)
    const zero = { [MARKET.toLowerCase()]: marketToken.getAmount(0) }
    expect(hasLenderPosition(account, zero)).toBe(false)
    expect(getLenderLoan(account, zero)).toBe(account.marketBalance)
  })

  it("keeps an unread wrapper balance unknown, even when direct holdings are known", () => {
    const account = makeAccount({ direct: "0", hasEverInteracted: false })
    const unread = { [MARKET.toLowerCase()]: null }
    expect(hasLenderPosition(account, unread)).toBeUndefined()
    expect(hasLenderPosition(account, undefined)).toBeUndefined()
    const direct = makeAccount({ direct: "2", hasEverInteracted: true })
    expect(hasLenderPosition(direct, unread)).toBe(true)
    expect(getLenderLoan(direct, unread)).toBeUndefined()
  })
})

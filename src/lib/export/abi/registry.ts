import {
  hooksFactoryV2_5Abi as hooksFactoryAbi,
  wildcatArchControllerAbi,
  wildcatMarketControllerAbi,
  wildcatMarketV2Abi,
} from "@wildcatfi/wildcat-sdk"
import { utils } from "ethers"

export const archControllerInterface = new utils.Interface([
  ...wildcatArchControllerAbi,
  "event MarketAdded(address controller,address market)",
  "event MarketRemoved(address market)",
  "event ControllerAdded(address factory,address controller)",
])
export const marketInterface = new utils.Interface([
  ...wildcatMarketV2Abi,
  "event DrawnAmountUpdated(uint256 previousDrawnAmount,uint256 newDrawnAmount)",
  "event RepaymentDateReached(uint256 effectiveTimestamp)",
  "event DefaultRecorded(uint256 effectiveTimestamp)",
  "event NukeProtectionRegistered(address indexed account)",
  "function acceptBorrowerTransferWithLimits(uint16,uint256,uint256)",
])
export const hooksFactoryInterface = new utils.Interface(hooksFactoryAbi)
export const marketControllerInterface = new utils.Interface(
  wildcatMarketControllerAbi,
)

const stateFields =
  "bool isClosed,uint128 maxTotalSupply,uint128 accruedProtocolFees,uint128 normalizedUnclaimedWithdrawals,uint104 scaledTotalSupply,uint104 scaledPendingWithdrawals,uint32 pendingWithdrawalExpiry,bool isDelinquent,uint32 timeDelinquent,uint16 protocolFeeBips,uint16 annualInterestBips,uint16 reserveRatioBips,uint112 scaleFactor,uint32 lastInterestAccruedTimestamp"

export const metadataInterface = new utils.Interface([
  "function version() view returns (string)",
  "function borrower() view returns (address)",
  "function feeRecipient() view returns (address)",
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function asset() view returns (address)",
  "function delinquencyFeeBips() view returns (uint16)",
  "function delinquencyGracePeriod() view returns (uint32)",
  "function withdrawalBatchDuration() view returns (uint32)",
  `function currentState() view returns (tuple(${stateFields}))`,
  `function previousState() view returns (tuple(${stateFields}))`,
  "function drawnAmount() view returns (uint256)",
  "function commitmentFeeBips() view returns (uint256)",
  "function repaymentDate() view returns (uint256)",
  "function repaymentDeadline() view returns (uint256)",
  "function totalAssets() view returns (uint256)",
  "function totalDebts() view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function scaledBalanceOf(address) view returns (uint256)",
  "function getWithdrawalBatch(uint32) view returns (tuple(uint104 scaledTotalAmount,uint104 scaledAmountBurned,uint128 normalizedAmountPaid))",
])

const extendedAccounting = new utils.Interface([
  `function currentState() view returns (tuple(${stateFields},uint128 withdrawalRemainder))`,
  `function previousState() view returns (tuple(${stateFields},uint128 withdrawalRemainder))`,
  "function getWithdrawalBatch(uint32) view returns (tuple(uint128 scaledTotalAmount,uint128 scaledAmountBurned,uint128 normalizedAmountPaid,uint128 paymentRemainder))",
])

// The legacy tuples omit the final carry word. Match the release lens by
// padding only the exact legacy length and rejecting truncated replies.
export function decodeAccountingResult(name: string, raw: string) {
  const legacyWords: Record<string, number> = {
    currentState: 14,
    previousState: 14,
    getWithdrawalBatch: 3,
  }
  const words = legacyWords[name]
  if (!words) return metadataInterface.decodeFunctionResult(name, raw)
  const size = utils.hexDataLength(raw)
  if (size === words * 32)
    return extendedAccounting.decodeFunctionResult(name, raw + "0".repeat(64))
  if (size !== (words + 1) * 32)
    throw new Error("Invalid market accounting tuple length")
  return extendedAccounting.decodeFunctionResult(name, raw)
}

export const erc20Interface = new utils.Interface([
  "event Transfer(address indexed from,address indexed to,uint256 value)",
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
])

export const MARKET_ADDED_TOPIC = utils.id("MarketAdded(address,address)")
export const MARKET_REMOVED_TOPIC = utils.id("MarketRemoved(address)")
export const CONTROLLER_ADDED_TOPIC = utils.id(
  "ControllerAdded(address,address)",
)
export const HOOKS_MARKET_DEPLOYED_TOPIC =
  hooksFactoryInterface.getEventTopic("MarketDeployed")
export const CONTROLLER_MARKET_DEPLOYED_TOPIC =
  marketControllerInterface.getEventTopic("MarketDeployed")
export const TRANSFER_TOPIC = utils.id("Transfer(address,address,uint256)")

export const supportedMarketTopics = new Map(
  Object.values(marketInterface.events).map((event) => [
    marketInterface.getEventTopic(event).toLowerCase(),
    event,
  ]),
)

export function decodeMarketAdded(log: { topics: string[]; data: string }) {
  if (log.topics.length > 1) {
    return {
      controller: utils
        .getAddress(`0x${log.topics[1].slice(-40)}`)
        .toLowerCase(),
      market: utils.getAddress(`0x${log.data.slice(-40)}`).toLowerCase(),
      layout: "controller_indexed" as const,
    }
  }
  const [controller, market] = utils.defaultAbiCoder.decode(
    ["address", "address"],
    log.data,
  )
  return {
    controller: String(controller).toLowerCase(),
    market: String(market).toLowerCase(),
    layout: "unindexed" as const,
  }
}

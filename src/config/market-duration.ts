import { SupportedChainId } from "@wildcatfi/wildcat-sdk"

const FIXED_TERM_DURATION_LIMITS = {
  [SupportedChainId.Mainnet]: 365,
  [SupportedChainId.Sepolia]: 730,
  [SupportedChainId.PlasmaMainnet]: 730,
  [SupportedChainId.PlasmaTestnet]: 730,
} as const satisfies Record<SupportedChainId, number>

// Ethereum defaults to 365 days. Existing policies from this template allow 730.
const ETHEREUM_TWO_YEAR_FIXED_TERM_TEMPLATE =
  "0x731c775385d0efb2cac61074ba2d885d343a09cd"

export const getMaxFixedTermDays = (
  chainId: SupportedChainId,
  hooksTemplate?: string,
) =>
  chainId === SupportedChainId.Mainnet &&
  hooksTemplate?.toLowerCase() === ETHEREUM_TWO_YEAR_FIXED_TERM_TEMPLATE
    ? 730
    : FIXED_TERM_DURATION_LIMITS[chainId]

/**
 * Periodic-term schedule bounds. These MUST mirror the constants enforced by the
 * deployed `PeriodicTermHooks` contract, or the create-market form will accept
 * values that revert on-chain.
 *
 *   MinimumPeriodDuration               = 6 minutes       (360s)  [testnet floor]
 *   MaximumPeriodDuration               = 365 days  (31_536_000s)
 *   MinimumWithdrawalWindowDuration     = 1 minute          (60s)
 *   MaximumInitialWithdrawalWindowDelay = 365 days  (31_536_000s)
 *   withdrawalWindowDuration < periodDuration (strict)
 *
 * NOTE: `minPeriodSeconds` is the testnet floor; when the protocol raises
 * `MinimumPeriodDuration` for mainnet, update this single constant.
 */
export const PERIODIC_TERM_LIMITS = {
  minPeriodSeconds: 360,
  maxPeriodSeconds: 31_536_000,
  minWindowSeconds: 60,
  maxInitialDelaySeconds: 31_536_000,
} as const

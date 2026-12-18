import { MarketAccount, TokenWrapper } from "@wildcatfi/wildcat-sdk"

import { LenderWithdrawalsForMarketResult } from "@/app/[locale]/lender/market/[address]/hooks/useGetLenderWithdrawals"
import { LenderMarketAction } from "@/utils/marketOnboarding"

export type MarketActionsProps = {
  marketAccount: MarketAccount
  withdrawals: LenderWithdrawalsForMarketResult
  showBorrowerPenaltyWarning?: boolean
  wrapper?: TokenWrapper
  hasWrapper?: boolean
  isLiveMarketReady: boolean
  isMarketDefaulted?: boolean
  isDefaultStatusUnknown?: boolean
  verifiedOnly?: boolean
  verificationAction?: LenderMarketAction
}

import type { ReactNode } from "react"

import { MarketAccount, TokenAmount } from "@wildcatfi/wildcat-sdk"

import { BorrowerWithName } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { SmallFilterSelectItem } from "@/components/SmallFilterSelect"
import type { DestinationsState } from "@/hooks/destinations/useDestinations"
import { getMarketStatusChip, MarketStatus } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"

export type TerminatedMarketsTableModel = {
  id: string
  chainId: number
  status: ReturnType<typeof getMarketStatusChip>
  term: ReturnType<typeof getMarketTypeChip>
  name: string
  borrower: string | undefined
  borrowerAddress: string | undefined
  borrowerDefaultedCount: number
  asset: string
  debt: TokenAmount | undefined
  capacity: TokenAmount
  loan: TokenAmount | undefined
  apr: number
  withdrawalBatchDuration: number
  hasPosition: boolean | undefined
  button?: string
  hasTokens?: boolean
  destinationsCount: number
  marketTokenSymbol: string
  verifiedOnly: boolean
}

export type TerminatedMarketsTableProps = {
  marketAccounts: MarketAccount[]
  borrowers: BorrowerWithName[]
  isLoading: boolean
  destinations: DestinationsState
  composableOnly: boolean
  verifiedOnly: boolean
  filters: {
    nameFilter: string
    assetFilter: SmallFilterSelectItem[]
    statusFilter: MarketStatus[]
    withdrawalCycleFilter?: SmallFilterSelectItem[]
  }
  mobileHeader?: ReactNode
}

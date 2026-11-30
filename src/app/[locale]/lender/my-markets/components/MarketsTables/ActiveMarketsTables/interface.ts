import type { ReactNode } from "react"

import {
  type DepositStatus,
  MarketAccount,
  TokenAmount,
} from "@wildcatfi/wildcat-sdk"

import { BorrowerWithName } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { SmallFilterSelectItem } from "@/components/SmallFilterSelect"
import type { DestinationsState } from "@/hooks/destinations/useDestinations"
import { LenderMyMarketsTab } from "@/store/slices/lenderDashboardSlice/lenderDashboardSlice"
import { getMarketStatusChip, MarketStatus } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"

export type ActiveMarketsTableModel = {
  id: string
  status: ReturnType<typeof getMarketStatusChip>
  term: ReturnType<typeof getMarketTypeChip>
  name: string
  depositStatus: DepositStatus
  verifiedOnly: boolean
  borrower: string | undefined
  borrowerAddress: string | undefined
  borrowerDefaultedCount: number
  asset: string
  debt: TokenAmount | undefined
  capacity: TokenAmount
  loan: TokenAmount | undefined
  apr: number
  withdrawalBatchDuration: number
  capacityLeft: TokenAmount
  hasEverInteracted: boolean
  chainId: number
  destinationsCount: number
  marketTokenSymbol: string
  button?: string
}

export type ActiveMarketsTableProps = {
  tab: LenderMyMarketsTab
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

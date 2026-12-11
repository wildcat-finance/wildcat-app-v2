import type { ReactNode } from "react"

import {
  DepositStatus,
  MarketAccount,
  TokenAmount,
} from "@wildcatfi/wildcat-sdk"

import { BorrowerWithName } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { SmallFilterSelectItem } from "@/components/SmallFilterSelect"
import type { DestinationsState } from "@/hooks/destinations/useDestinations"
import {
  MarketOnboardingByAddress,
  MarketOnboardingMode,
} from "@/utils/marketOnboarding"
import { getMarketStatusChip, MarketStatus } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"

export type OtherMarketsTableModel = {
  id: string
  chainId: number
  status: ReturnType<typeof getMarketStatusChip>
  term: ReturnType<typeof getMarketTypeChip>
  name: string
  verifiedOnly: boolean
  borrower: string | undefined
  borrowerAddress: string | undefined
  borrowerDefaultedCount: number
  asset: string
  debt: TokenAmount | undefined
  capacity: TokenAmount
  apr: number
  isRevolving?: boolean
  maxAprBips?: number
  periodicSchedule?: {
    withdrawalWindowDuration: number
    periodDuration: number
  }
  withdrawalBatchDuration: number
  onboardingMode: MarketOnboardingMode | undefined
  depositStatus: DepositStatus
  acceptsKyc: boolean
  canRequestFromBorrower: boolean
  button?: string
  capacityLeft: TokenAmount
  destinationsCount: number
  marketTokenSymbol: string
}

export type OtherMarketsTableProps = {
  marketAccounts: MarketAccount[]
  onboardingByMarket: MarketOnboardingByAddress
  borrowers: BorrowerWithName[]
  isLoading: boolean
  filters: {
    nameFilter: string
    assetFilter: SmallFilterSelectItem[]
    statusFilter: MarketStatus[]
    withdrawalCycleFilter?: SmallFilterSelectItem[]
    composableOnly?: boolean
    verifiedOnly?: boolean
  }
  destinations: DestinationsState
  mobileHeader?: ReactNode
}

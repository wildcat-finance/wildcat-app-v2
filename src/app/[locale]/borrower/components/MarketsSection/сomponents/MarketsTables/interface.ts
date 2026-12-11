import { GridColDef } from "@mui/x-data-grid"
import { Market, MarketAccount } from "@wildcatfi/wildcat-sdk"

import { SmallFilterSelectItem } from "@/components/SmallFilterSelect"
import { MarketLiveDataStatus } from "@/utils/marketLiveData"
import { MarketStatus } from "@/utils/marketStatus"

export type MarketsTablesProps = {
  marketAccounts: MarketAccount[]
  isLoading: boolean
  liveDataStatus: MarketLiveDataStatus
  isVerifiedOnly: (market: Market) => boolean
  verifiedOnly: boolean
  filters: {
    nameFilter: string
    assetFilter: SmallFilterSelectItem[]
    statusFilter: MarketStatus[]
    withdrawalCycleFilter?: SmallFilterSelectItem[]
  }
}

export type TypeSafeColDef<T> = GridColDef & { field: keyof T }

import { ReactNode } from "react"

import { SmallFilterSelectItem } from "@/components/SmallFilterSelect"
import { MarketStatus } from "@/utils/marketStatus"

export type MarketsTableAccordionProps = {
  isOpen?: boolean
  isLoading: boolean

  label: string
  marketsLength?: number
  type?: string
  noMarketsTitle?: string
  noMarketsSubtitle?: string
  emptyState?: ReactNode

  showNoFilteredMarkets?: boolean
  statusFilter?: MarketStatus[]
  assetFilter?: SmallFilterSelectItem[]
  nameFilter?: string
  composableFilter?: boolean
  verifiedFilter?: boolean

  minContentWidth?: number

  hideSummary?: boolean

  children: ReactNode
}

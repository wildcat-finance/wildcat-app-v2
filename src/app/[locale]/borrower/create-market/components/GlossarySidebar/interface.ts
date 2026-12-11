import { CreateMarketSteps } from "@/store/slices/createMarketSidebarSlice/createMarketSidebarSlice"

export type GlossaryItem = {
  id?: string
  title: string
  description: string
}

export type GlossarySidebarProps = {
  hideGlossary?: boolean
  items?: GlossaryItem[]
  marketType?: string
  step?: CreateMarketSteps
  highlightedId?: string | null
}

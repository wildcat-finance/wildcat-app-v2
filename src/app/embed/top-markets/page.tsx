"use client"

import { TopMarketsSection } from "@/app/embed/components/TopMarketsSection"

import { useEmbedMarkets } from "../hooks/useEmbedMarkets"
import { useIframeHeight } from "../hooks/useIframeHeight"

export default function TopMarketsEmbedPage() {
  const {
    accounts,
    onboardingByMarket,
    borrowers,
    usdPrices,
    defaults,
    isLoading,
    isError,
  } = useEmbedMarkets()
  const containerRef = useIframeHeight("top-markets")

  return (
    <div ref={containerRef} style={{ paddingBottom: "24px" }}>
      <TopMarketsSection
        accounts={accounts}
        onboardingByMarket={onboardingByMarket}
        borrowers={borrowers}
        usdPrices={usdPrices}
        defaults={defaults}
        isLoading={isLoading}
        isError={isError}
      />
    </div>
  )
}

import { Box, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { MARKET_BAR_ORDER } from "@/app/[locale]/lender/market/[address]/components/BarCharts/CapacityBarChart/constants"
import { useGenerateCapacityBarData } from "@/app/[locale]/lender/market/[address]/components/BarCharts/CapacityBarChart/hooks/useGenerateCapacityBarData"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { COLORS } from "@/theme/colors"
import { formatTokenWithCommas } from "@/utils/formatters"

import { BarChartProps } from "../interface"

export const CapacityBarChart = ({
  marketAccount,
  isLender,
}: BarChartProps & { isLender?: boolean }) => {
  const { t } = useTranslation()
  const isMobile = useMobileResolution()

  const barRawData = useGenerateCapacityBarData(marketAccount)

  const showLenderBreakdown = isLender && barRawData.myLoan !== undefined
  const barOrders = showLenderBreakdown
    ? MARKET_BAR_ORDER.healthyBarchartOrder
    : MARKET_BAR_ORDER.otherBarchartOrder
  const legendItemsOrder = showLenderBreakdown
    ? MARKET_BAR_ORDER.healthyLegendOrder
    : MARKET_BAR_ORDER.otherLegendOrder

  const bars = barOrders
    .filter((barId) => barRawData[barId] !== undefined)
    .map((barId) => barRawData[barId])
    .filter((chartItem) => !chartItem.hide && !chartItem.value.raw.isZero())

  const legendItems = legendItemsOrder
    .filter((barId) => barRawData[barId] !== undefined)
    .map((barId) => barRawData[barId])

  const marketCapacity = marketAccount.market.maxTotalSupply

  return (
    <Box marginTop={isMobile ? "0px" : "12px"}>
      <Box
        sx={{
          backgroundColor: isMobile ? COLORS.white : "transparent",
          borderRadius: isMobile ? "14px" : 0,
          padding: isMobile ? "16px" : 0,
          overflow: isMobile ? "hidden" : "visible",
        }}
      >
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <Typography
              variant={isMobile ? "mobH3" : "title3"}
              sx={{ color: COLORS.blackRock }}
            >
              {t("lenderMarketDetails.barchart.capacity.title")}
            </Typography>

            <Typography
              variant={isMobile ? "mobH3" : "title3"}
              sx={{ color: COLORS.blackRock, whiteSpace: "nowrap" }}
            >
              {`${formatTokenWithCommas(marketCapacity)} ${
                marketAccount.market.underlyingToken.symbol
              }`}
            </Typography>
          </Box>

          <Box
            sx={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: "2px",
              marginTop: isMobile ? "16px" : "24px",
            }}
          >
            {marketCapacity.gt(0) && bars.length > 0 ? (
              bars.map((chartItem) => {
                const numericPct = parseFloat(chartItem.width)
                const flexGrow =
                  Number.isFinite(numericPct) && numericPct > 0 ? numericPct : 1

                return (
                  <Box
                    key={chartItem.id}
                    sx={{
                      height: "4px",
                      borderRadius: "999px",
                      backgroundColor: chartItem.color,
                      flex: `${flexGrow} 1 0%`,
                      minWidth: "4px",
                    }}
                  />
                )
              })
            ) : (
              <Box
                sx={{
                  width: "100%",
                  height: "4px",
                  borderRadius: "999px",
                  backgroundColor: COLORS.athensGrey,
                }}
              />
            )}
          </Box>

          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: isMobile ? "8px 16px" : "12px 16px",
              marginTop: isMobile ? "16px" : "20px",
            }}
          >
            {legendItems.map((chartItem) => (
              <Box
                key={chartItem.id}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <Box
                  sx={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "2px",
                    backgroundColor: chartItem.color,
                    flexShrink: 0,
                  }}
                />
                <Typography
                  variant={isMobile ? "mobText3" : "text3"}
                  sx={{
                    color: COLORS.blackRock,
                    paddingLeft: "4px",
                    whiteSpace: "nowrap",
                  }}
                >
                  {chartItem.label}
                </Typography>
                <Typography
                  variant={isMobile ? "mobText3" : "text3"}
                  sx={{
                    color: COLORS.blackRock,
                    whiteSpace: "nowrap",
                  }}
                >
                  {`${formatTokenWithCommas(chartItem.value)} ${
                    chartItem.asset
                  }`}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
  )
}

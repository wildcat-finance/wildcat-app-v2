import * as React from "react"

import { Box, Typography } from "@mui/material"
import type { Market } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import { COLORS } from "@/theme/colors"
import { dayjs } from "@/utils/dayjs"
import { formatBps } from "@/utils/formatters"
import {
  getMarketAprDisplayBips,
  isRevolvingAprMarket,
} from "@/utils/marketApr"

export type RevolvingAprHistoryPoint = {
  timestamp: number
  aprPercent: number
  drawnAmount: number
  utilizationPercent: number
}

export type RevolvingAprHistoryChartProps = {
  market: Market
  /** Optional historical time-series points; falls back to current on-chain snapshot if empty. */
  points?: RevolvingAprHistoryPoint[]
}

type RangeKey = "7D" | "30D" | "90D" | "All"
const RANGES: RangeKey[] = ["7D", "30D", "90D", "All"]
const RANGE_DAYS: Record<RangeKey, number | null> = {
  "7D": 7,
  "30D": 30,
  "90D": 90,
  All: null,
}

const CHART_WIDTH = 774
const PLOT_LEFT = 40
const PLOT_RIGHT = 764
const APR_HEIGHT = 110
const DRAWN_HEIGHT = 90

const niceMax = (value: number, fallback: number) => {
  if (!Number.isFinite(value) || value <= 0) return fallback
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const normalized = value / magnitude
  let step = 10
  if (normalized <= 2) step = 2
  else if (normalized <= 5) step = 5
  return Math.ceil(value / ((step * magnitude) / 2)) * ((step * magnitude) / 2)
}

export const RevolvingAprHistoryChart = ({
  market,
  points = [],
}: RevolvingAprHistoryChartProps) => {
  const { t } = useTranslation()
  const [range, setRange] = React.useState<RangeKey>("30D")
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null)

  const isRevolving = isRevolvingAprMarket(market)
  const aprDisplay = getMarketAprDisplayBips(market)
  const currentAprPercent = aprDisplay.currentEffectiveLenderAprBips / 100
  const currentUtilPercent = (aprDisplay.utilizationBips ?? 0) / 100
  const { symbol } = market.underlyingToken

  const currentDrawn = (() => {
    if (market.totalSupply && market.totalAssets) {
      const diff = market.totalSupply.raw.sub(market.totalAssets.raw)
      if (diff.gt(0)) {
        return Number(market.underlyingToken.getAmount(diff).format(2, false))
      }
    }
    return 0
  })()

  const filteredPoints = React.useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000)
    const lookbackDays = RANGE_DAYS[range]
    const cutoff = lookbackDays ? nowSec - lookbackDays * 86_400 : 0
    const inRange = points.filter((p) => p.timestamp >= cutoff)
    if (inRange.length >= 2) return inRange
    if (inRange.length === 1) {
      return [
        { ...inRange[0], timestamp: inRange[0].timestamp - 86_400 },
        inRange[0],
      ]
    }
    // Single-snapshot fallback so the component renders cleanly even when no history is indexed yet.
    return [
      {
        timestamp: nowSec - (lookbackDays ?? 30) * 86_400,
        aprPercent: currentAprPercent,
        drawnAmount: currentDrawn,
        utilizationPercent: currentUtilPercent,
      },
      {
        timestamp: nowSec,
        aprPercent: currentAprPercent,
        drawnAmount: currentDrawn,
        utilizationPercent: currentUtilPercent,
      },
    ]
  }, [points, range, currentAprPercent, currentDrawn, currentUtilPercent])

  if (!isRevolving) return null

  const aprValues = filteredPoints.map((p) => p.aprPercent)
  const aprMinRaw = Math.min(...aprValues)
  const aprMaxRaw = Math.max(...aprValues)
  const aprMin = Math.max(0, Math.floor((aprMinRaw - 1) / 2) * 2)
  const aprMax = Math.max(aprMin + 6, Math.ceil((aprMaxRaw + 1) / 2) * 2)
  const aprTicks = [
    aprMin,
    aprMin + (aprMax - aprMin) / 3,
    aprMin + ((aprMax - aprMin) * 2) / 3,
    aprMax,
  ]

  const drawnMax = niceMax(
    Math.max(...filteredPoints.map((p) => p.drawnAmount), 0),
    600,
  )
  const drawnTicks = [0, drawnMax / 3, (drawnMax * 2) / 3, drawnMax]

  const xAt = (idx: number) =>
    PLOT_LEFT +
    (filteredPoints.length > 1
      ? (idx / (filteredPoints.length - 1)) * (PLOT_RIGHT - PLOT_LEFT)
      : (PLOT_RIGHT - PLOT_LEFT) / 2)
  const yApr = (val: number) =>
    10 + ((aprMax - val) / Math.max(aprMax - aprMin, 0.01)) * (APR_HEIGHT - 20)
  const yDrawn = (val: number) =>
    8 + ((drawnMax - val) / Math.max(drawnMax, 1)) * (DRAWN_HEIGHT - 16)

  const aprPath = filteredPoints
    .map(
      (p, idx) =>
        `${idx === 0 ? "M" : "L"}${xAt(idx).toFixed(1)} ${yApr(
          p.aprPercent,
        ).toFixed(1)}`,
    )
    .join(" ")
  const aprAreaPath = `${aprPath} L${xAt(filteredPoints.length - 1).toFixed(
    1,
  )} ${APR_HEIGHT - 10} L${xAt(0).toFixed(1)} ${APR_HEIGHT - 10} Z`

  const drawnPath = filteredPoints
    .map(
      (p, idx) =>
        `${idx === 0 ? "M" : "L"}${xAt(idx).toFixed(1)} ${yDrawn(
          p.drawnAmount,
        ).toFixed(1)}`,
    )
    .join(" ")
  const drawnAreaPath = `${drawnPath} L${xAt(filteredPoints.length - 1).toFixed(
    1,
  )} ${DRAWN_HEIGHT - 8} L${xAt(0).toFixed(1)} ${DRAWN_HEIGHT - 8} Z`

  const hoveredPoint =
    hoveredIdx !== null ? filteredPoints[hoveredIdx] : undefined
  const hoveredX = hoveredIdx !== null ? xAt(hoveredIdx) : 0

  const xLabelIndices =
    filteredPoints.length >= 5
      ? [
          0,
          Math.floor((filteredPoints.length - 1) * 0.25),
          Math.floor((filteredPoints.length - 1) * 0.5),
          Math.floor((filteredPoints.length - 1) * 0.75),
          filteredPoints.length - 1,
        ]
      : filteredPoints.map((_, idx) => idx)

  return (
    <Box
      sx={{
        width: "100%",
        boxSizing: "border-box",
        backgroundColor: COLORS.white,
        border: `1px solid ${COLORS.athensGrey}`,
        borderRadius: "14px",
        padding: "16px",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
      }}
    >
      {/* Header row */}
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          flexWrap: { xs: "wrap", sm: "nowrap" },
          gap: "8px 12px",
        }}
      >
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: "2px",
            flex: "1 1 0",
            minWidth: 0,
          }}
        >
          <Typography
            sx={{
              fontSize: "14px",
              lineHeight: "20px",
              fontWeight: 600,
              color: COLORS.blackRock,
            }}
          >
            {t("marketDetails.shared.aprHistory.title")}
          </Typography>
          <Typography
            sx={{
              fontSize: "12px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.manate,
            }}
          >
            {t("marketDetails.shared.aprHistory.subtitle")}
          </Typography>
        </Box>

        {/* Range selector */}
        <Box
          sx={{
            backgroundColor: COLORS.blackHaze,
            borderRadius: "8px",
            padding: "2px",
            display: "flex",
            gap: "2px",
            flexShrink: 0,
          }}
        >
          {RANGES.map((item) => {
            const active = range === item
            return (
              <Box
                key={item}
                component="button"
                type="button"
                onClick={() => setRange(item)}
                sx={{
                  border: "none",
                  cursor: "pointer",
                  padding: "4px 10px",
                  borderRadius: "6px",
                  backgroundColor: active ? COLORS.white : "transparent",
                  fontSize: "12px",
                  lineHeight: "16px",
                  fontWeight: active ? 600 : 500,
                  color: active ? COLORS.blackRock : COLORS.manate,
                  fontFamily: "inherit",
                }}
              >
                {item}
              </Box>
            )
          })}
        </Box>
      </Box>

      {/* Top chart: Lender APR, % */}
      <Typography
        sx={{
          fontSize: "11px",
          lineHeight: "14px",
          fontWeight: 600,
          color: COLORS.manate,
        }}
      >
        {t("marketDetails.shared.aprHistory.lenderAprAxis")}
      </Typography>

      <Box
        sx={{ position: "relative", width: "100%" }}
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <Box
          component="svg"
          viewBox={`0 0 ${CHART_WIDTH} ${APR_HEIGHT}`}
          sx={{
            display: "block",
            width: "100%",
            height: `${APR_HEIGHT}px`,
            overflow: "visible",
          }}
        >
          {aprTicks.map((tick) => {
            const yPos = yApr(tick)
            return (
              <g key={tick}>
                <line
                  x1={PLOT_LEFT}
                  x2={PLOT_RIGHT}
                  y1={yPos}
                  y2={yPos}
                  stroke={COLORS.athensGrey}
                  strokeWidth={1}
                />
                <text
                  x={0}
                  y={yPos + 4}
                  fontSize={11}
                  fill={COLORS.manate}
                  fontWeight={500}
                >
                  {Math.round(tick)}%
                </text>
              </g>
            )
          })}

          <path d={aprAreaPath} fill={COLORS.blueRibbon} fillOpacity={0.08} />
          <path
            d={aprPath}
            fill="none"
            stroke={COLORS.blueRibbon}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Current value callout */}
          <text
            x={PLOT_RIGHT}
            y={Math.max(12, yApr(currentAprPercent) - 8)}
            textAnchor="end"
            fontSize={11}
            fontWeight={600}
            fill={COLORS.blackRock}
          >
            {t("marketDetails.shared.aprHistory.nowLabel", {
              apr: formatBps(aprDisplay.currentEffectiveLenderAprBips),
            })}
          </text>

          {/* Interactive hover columns */}
          {filteredPoints.map((pt, idx) => {
            const x = xAt(idx)
            const colWidth =
              filteredPoints.length > 1
                ? (PLOT_RIGHT - PLOT_LEFT) / (filteredPoints.length - 1)
                : PLOT_RIGHT - PLOT_LEFT
            return (
              <rect
                key={pt.timestamp}
                x={x - colWidth / 2}
                y={0}
                width={colWidth}
                height={APR_HEIGHT}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(idx)}
              />
            )
          })}

          {hoveredPoint && (
            <>
              <line
                x1={hoveredX}
                x2={hoveredX}
                y1={0}
                y2={APR_HEIGHT}
                stroke={COLORS.greySuit}
                strokeDasharray="3 3"
              />
              <circle
                cx={hoveredX}
                cy={yApr(hoveredPoint.aprPercent)}
                r={4}
                fill={COLORS.white}
                stroke={COLORS.blueRibbon}
                strokeWidth={2}
              />
            </>
          )}
        </Box>

        {hoveredPoint && (
          <Box
            sx={{
              position: "absolute",
              top: "6px",
              left: `${Math.min(
                Math.max((hoveredX / CHART_WIDTH) * 100, 12),
                70,
              )}%`,
              backgroundColor: COLORS.blackRock,
              borderRadius: "8px",
              padding: "8px 10px",
              boxShadow: "0px 4px 12px rgba(0,0,0,0.12)",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
              pointerEvents: "none",
              zIndex: 2,
            }}
          >
            <Typography
              sx={{
                fontSize: "12px",
                lineHeight: "16px",
                fontWeight: 600,
                color: COLORS.white,
                whiteSpace: "nowrap",
              }}
            >
              {dayjs.unix(hoveredPoint.timestamp).utc().format("D MMM YYYY")}
            </Typography>
            <Typography
              sx={{
                fontSize: "12px",
                lineHeight: "16px",
                fontWeight: 500,
                color: COLORS.whiteLilac,
                whiteSpace: "nowrap",
              }}
            >
              {t("marketDetails.shared.aprHistory.tooltipApr", {
                apr: hoveredPoint.aprPercent.toFixed(2),
              })}
            </Typography>
            <Typography
              sx={{
                fontSize: "12px",
                lineHeight: "16px",
                fontWeight: 500,
                color: COLORS.whiteLilac,
                whiteSpace: "nowrap",
              }}
            >
              {t("marketDetails.shared.aprHistory.tooltipDrawn", {
                amount: Math.round(hoveredPoint.drawnAmount).toLocaleString(),
                symbol,
                percent: Math.round(hoveredPoint.utilizationPercent),
              })}
            </Typography>
          </Box>
        )}
      </Box>

      {/* Bottom chart: Drawn by the borrower */}
      <Typography
        sx={{
          fontSize: "11px",
          lineHeight: "14px",
          fontWeight: 600,
          color: COLORS.manate,
        }}
      >
        {t("marketDetails.shared.aprHistory.drawnAxis", { symbol })}
      </Typography>

      <Box
        component="svg"
        viewBox={`0 0 ${CHART_WIDTH} ${DRAWN_HEIGHT}`}
        sx={{
          display: "block",
          width: "100%",
          height: `${DRAWN_HEIGHT}px`,
          overflow: "visible",
        }}
      >
        {drawnTicks.map((tick) => {
          const yPos = yDrawn(tick)
          return (
            <g key={tick}>
              <line
                x1={PLOT_LEFT}
                x2={PLOT_RIGHT}
                y1={yPos}
                y2={yPos}
                stroke={COLORS.athensGrey}
                strokeWidth={1}
              />
              <text
                x={0}
                y={yPos + 4}
                fontSize={11}
                fill={COLORS.manate}
                fontWeight={500}
              >
                {Math.round(tick)}
              </text>
            </g>
          )
        })}

        <path d={drawnAreaPath} fill={COLORS.santasGrey} fillOpacity={0.14} />
        <path
          d={drawnPath}
          fill="none"
          stroke={COLORS.manate}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {hoveredPoint && (
          <>
            <line
              x1={hoveredX}
              x2={hoveredX}
              y1={0}
              y2={DRAWN_HEIGHT}
              stroke={COLORS.greySuit}
              strokeDasharray="3 3"
            />
            <circle
              cx={hoveredX}
              cy={yDrawn(hoveredPoint.drawnAmount)}
              r={3.5}
              fill={COLORS.white}
              stroke={COLORS.manate}
              strokeWidth={1.75}
            />
          </>
        )}
      </Box>

      {/* X axis dates */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          paddingLeft: "40px",
        }}
      >
        {xLabelIndices.map((idx) => (
          <Typography
            key={`${idx}-${filteredPoints[idx].timestamp}`}
            sx={{
              fontSize: "11px",
              lineHeight: "14px",
              fontWeight: 500,
              color: COLORS.manate,
              whiteSpace: "nowrap",
            }}
          >
            {dayjs.unix(filteredPoints[idx].timestamp).utc().format("D MMM")}
          </Typography>
        ))}
      </Box>
    </Box>
  )
}

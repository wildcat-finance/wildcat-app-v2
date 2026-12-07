import { Box, Typography } from "@mui/material"
import type { Market } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import { TooltipButton } from "@/components/TooltipButton"
import { COLORS } from "@/theme/colors"
import { formatBps } from "@/utils/formatters"

import { getRevolvingAprCurve } from "./model"

// Exact Figma plot geometry (node 237:62910): 56px plot box, top dashed line at y=8, baseline at y=50.
const PLOT_HEIGHT = 56
const PLOT_TOP = 8
const PLOT_BOTTOM = 50
const Y_AXIS_WIDTH = 34

export const RevolvingAprCurve = ({ market }: { market: Market }) => {
  const { t } = useTranslation()
  const curve = getRevolvingAprCurve(market)
  const range = curve ? curve.maximumAprBips - curve.minimumAprBips : 0

  const utilizationPct = (curve?.utilizationBips ?? 0) / 100
  const yPos = (apr: number) =>
    curve && range > 0
      ? PLOT_BOTTOM -
        ((apr - curve.minimumAprBips) / range) * (PLOT_BOTTOM - PLOT_TOP)
      : (PLOT_TOP + PLOT_BOTTOM) / 2

  const minY = curve ? yPos(curve.minimumAprBips) : PLOT_BOTTOM
  const maxY = curve ? yPos(curve.maximumAprBips) : PLOT_TOP
  const markerY = curve ? yPos(curve.currentAprBips) : PLOT_BOTTOM

  // Position the "now" callout pill right above the dot, aligned left at 0% and right at 100% so it stays inside the chart.
  const badgeTopPx = Math.max(markerY - 22, 0)
  const badgeHorizontalSx = (() => {
    if (utilizationPct <= 15) {
      return { left: 0 }
    }
    if (utilizationPct >= 85) {
      return { right: 0 }
    }
    return {
      left: `${utilizationPct}%`,
      transform: "translateX(-50%)",
    }
  })()

  return (
    <Box
      sx={{
        width: "100%",
        boxSizing: "border-box",
        backgroundColor: COLORS.hintOfRed,
        border: `1px solid ${COLORS.iron}`,
        borderRadius: "12px",
        padding: "10px 12px",
        minWidth: 0,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Typography
          sx={{
            fontSize: "13px",
            lineHeight: "20px",
            fontWeight: 500,
            color: COLORS.blackRock,
          }}
        >
          {t("common.fields.lenderApr")}
        </Typography>
        <TooltipButton value={t("marketDetails.shared.aprCurve.tooltip")} />
      </Box>

      {curve ? (
        <>
          <Typography
            sx={{
              fontSize: "11px",
              lineHeight: "16px",
              fontWeight: 500,
              color: COLORS.manate,
            }}
          >
            {t("marketDetails.shared.aprCurve.subtitle")}
          </Typography>

          <Box
            component="figure"
            role="img"
            aria-label={t("marketDetails.shared.aprCurve.accessible", {
              current: formatBps(curve.currentAprBips),
              utilization: formatBps(curve.utilizationBips),
              minimum: formatBps(curve.minimumAprBips),
              maximum: formatBps(curve.maximumAprBips),
            })}
            sx={{ margin: "14px 0 0" }}
          >
            {/* Plot row: fixed-pixel HTML Y-axis labels + non-distorted curve area */}
            <Box
              sx={{
                position: "relative",
                width: "100%",
                height: `${PLOT_HEIGHT}px`,
              }}
            >
              {/* Y-axis labels (HTML so font size never scales with container width) */}
              {range > 0 && (
                <Typography
                  aria-hidden
                  sx={{
                    position: "absolute",
                    left: 0,
                    top: "1px",
                    width: `${Y_AXIS_WIDTH - 6}px`,
                    fontSize: "11px",
                    lineHeight: "16px",
                    fontWeight: 500,
                    color: COLORS.manate,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {formatBps(curve.maximumAprBips)}%
                </Typography>
              )}
              <Typography
                aria-hidden
                sx={{
                  position: "absolute",
                  left: 0,
                  top: `${PLOT_BOTTOM - 8}px`,
                  width: `${Y_AXIS_WIDTH - 6}px`,
                  fontSize: "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: COLORS.manate,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {formatBps(curve.minimumAprBips)}%
              </Typography>

              {/* Plot canvas to the right of Y-axis labels */}
              <Box
                sx={{
                  position: "absolute",
                  left: `${Y_AXIS_WIDTH}px`,
                  right: 0,
                  top: 0,
                  height: `${PLOT_HEIGHT}px`,
                }}
              >
                <Box
                  component="svg"
                  viewBox={`0 0 100 ${PLOT_HEIGHT}`}
                  preserveAspectRatio="none"
                  aria-hidden
                  sx={{
                    display: "block",
                    width: "100%",
                    height: `${PLOT_HEIGHT}px`,
                    overflow: "visible",
                    pointerEvents: "none",
                  }}
                >
                  {/* Top horizontal dashed grid line at max APR (y=8) */}
                  {range > 0 && (
                    <line
                      x1={0}
                      x2={100}
                      y1={PLOT_TOP}
                      y2={PLOT_TOP}
                      stroke={COLORS.whiteLilac}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}

                  {/* Baseline (y=50) */}
                  <line
                    x1={0}
                    x2={100}
                    y1={PLOT_BOTTOM}
                    y2={PLOT_BOTTOM}
                    stroke={COLORS.whiteLilac}
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />

                  {/* Remaining curve segment (current -> 100%) in light grey */}
                  <line
                    x1={utilizationPct}
                    y1={markerY}
                    x2={100}
                    y2={maxY}
                    stroke={COLORS.iron}
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />

                  {/* Active curve segment (0% -> current) in blue */}
                  <line
                    x1={0}
                    y1={minY}
                    x2={utilizationPct}
                    y2={markerY}
                    stroke={COLORS.blueRibbon}
                    strokeWidth={1.75}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />

                  {/* Dashed vertical reference line */}
                  <line
                    x1={utilizationPct}
                    x2={utilizationPct}
                    y1={markerY}
                    y2={PLOT_BOTTOM}
                    stroke={COLORS.blueRibbon}
                    strokeOpacity={0.55}
                    strokeDasharray="2 2"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />

                  {/* Keep an SVG circle element for accessibility/unit-test parity */}
                  <circle cx={utilizationPct} cy={markerY} r={0} fill="none" />
                </Box>

                {/* Crisp circular HTML marker dot (never distorts with aspect ratio) */}
                <Box
                  aria-hidden
                  sx={{
                    position: "absolute",
                    left: `${utilizationPct}%`,
                    top: `${markerY}px`,
                    transform: "translate(-50%, -50%)",
                    width: "6px",
                    height: "6px",
                    borderRadius: "50%",
                    boxSizing: "border-box",
                    backgroundColor: COLORS.white,
                    border: `1.5px solid ${COLORS.blueRibbon}`,
                    pointerEvents: "none",
                  }}
                />

                {/* Display-only current APR callout pill sitting next to the dot, kept inside plot at 0% / 100% */}
                <Box
                  aria-hidden
                  sx={{
                    position: "absolute",
                    top: `${badgeTopPx}px`,
                    ...badgeHorizontalSx,
                    height: "18px",
                    boxSizing: "border-box",
                    display: "flex",
                    alignItems: "center",
                    backgroundColor: COLORS.glitter,
                    border: `1px solid ${COLORS.hawkesBlue}`,
                    borderRadius: "999px",
                    padding: "0 8px",
                    pointerEvents: "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: "11px",
                      lineHeight: "16px",
                      fontWeight: 500,
                      color: COLORS.ultramarineBlue,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {t("marketDetails.shared.aprCurve.nowDrawnBadge", {
                      apr: formatBps(curve.currentAprBips),
                      utilization: Math.round(curve.utilizationBips / 100),
                    })}
                  </Typography>
                </Box>
              </Box>
            </Box>

            {/* X-axis labels (HTML 11px so they never scale up on wider viewports) */}
            <Box
              aria-hidden
              sx={{
                display: "flex",
                justifyContent: "space-between",
                paddingLeft: `${Y_AXIS_WIDTH}px`,
                marginTop: "2px",
              }}
            >
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: COLORS.manate,
                }}
              >
                {t("marketDetails.shared.aprCurve.zeroDrawn")}
              </Typography>
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: COLORS.manate,
                }}
              >
                {t("marketDetails.shared.aprCurve.fullDrawn")}
              </Typography>
            </Box>
          </Box>

          {curve.penaltyAprBips > 0 && (
            <Typography
              variant="text4"
              component="div"
              color={COLORS.dullRed}
              sx={{ marginTop: "6px" }}
            >
              {t("marketDetails.shared.aprCurve.penalty", {
                apr: formatBps(curve.penaltyAprBips),
              })}
            </Typography>
          )}
        </>
      ) : (
        <Typography
          variant="text3"
          component="div"
          color={COLORS.matteSilver}
          sx={{ padding: "12px 0" }}
        >
          {t(
            market.isClosed
              ? "marketDetails.shared.withdrawalCycle.ended"
              : "marketDetails.shared.aprCurve.unavailable",
          )}
        </Typography>
      )}
    </Box>
  )
}

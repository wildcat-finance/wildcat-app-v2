import * as React from "react"

import { Box, Typography } from "@mui/material"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import { MarketStatusAndTermChip } from "@/components/@extended/MarketStatusAndTermChip"
import { BorrowerProfileChip } from "@/components/BorrowerProfileChip"
import { NetworkIcon } from "@/components/NetworkIcon"
import { ROUTES } from "@/routes"
import { COLORS } from "@/theme/colors"
import { lh, pxToRem } from "@/theme/units"
import { formatBps } from "@/utils/formatters"
import { getMarketStatusChip } from "@/utils/marketStatus"

import {
  CardChipStyle,
  CardTextStyle,
  SupplyProgressFillStyle,
  SupplyProgressTrackStyle,
} from "../style"

export type TrendingMarketDetailsProps = {
  marketName: string
  borrower: string
  borrowerAddress: string
  asset: string
  chainId?: number
  suppliedPct: number
  supplied: string
  capacity: string
  status: ReturnType<typeof getMarketStatusChip>
  termLabel: string
  apr: number
}

export const TrendingAssetChip = ({
  asset,
  chainId,
  size = "default",
}: {
  asset: string
  chainId?: number
  size?: "default" | "value"
}) => (
  <Box sx={{ ...CardChipStyle, ...(size === "value" && { gap: "4px" }) }}>
    {chainId && (
      <NetworkIcon
        chainId={chainId as SupportedChainId}
        width={10}
        height={10}
      />
    )}
    <Typography
      variant={size === "value" ? "mobText3" : "text4"}
      sx={{
        ...CardTextStyle,
        ...(size === "value" && {
          fontSize: pxToRem(13),
          lineHeight: lh(20, 13),
        }),
        color: COLORS.blackRock,
        whiteSpace: "nowrap",
      }}
    >
      {asset}
    </Typography>
  </Box>
)

export const TrendingMarketDetails = ({
  marketName,
  borrower,
  borrowerAddress,
  asset,
  chainId,
  suppliedPct,
  supplied,
  capacity,
  status,
  termLabel,
  apr,
}: TrendingMarketDetailsProps) => {
  const { t } = useTranslation()

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        margin: "0 4px",
        padding: "12px 2px 8px",
        borderTop: `1px solid ${COLORS.iron}`,
      }}
    >
      <Box sx={{ display: "flex", overflow: "hidden", paddingBottom: "10px" }}>
        <MarketStatusAndTermChip
          status={status}
          termLabel={termLabel}
          size="card"
        />
      </Box>

      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          gap: "6px",
          paddingBottom: "8px",
        }}
      >
        <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <Typography
            variant="text2Highlighted"
            sx={{
              overflow: "hidden",
              color: COLORS.blackRock,
              fontSize: pxToRem(14),
              lineHeight: lh(20, 14),
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {marketName}
          </Typography>
          <Typography
            variant="text4"
            sx={{
              ...CardTextStyle,
              color: COLORS.blackRock,
              opacity: 0.8,
              fontVariantNumeric: "tabular-nums",
              whiteSpace: "nowrap",
            }}
          >
            {t("trendingMarkets.apr", { apr: formatBps(apr) })}
          </Typography>
        </Box>
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "4px 2px",
          }}
        >
          <BorrowerProfileChip
            borrower={borrower}
            size="card"
            href={`${ROUTES.lender.profile}/${borrowerAddress}`}
          />
          <TrendingAssetChip asset={asset} chainId={chainId} />
        </Box>
      </Box>

      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          gap: "5px",
          padding: "6px 2px 0",
        }}
      >
        <Box sx={SupplyProgressTrackStyle}>
          <Box
            sx={{
              ...SupplyProgressFillStyle,
              width: `${Math.min(100, Math.max(0, suppliedPct))}%`,
            }}
          />
        </Box>

        <Typography
          variant="text4"
          sx={{ ...CardTextStyle, color: COLORS.manate }}
        >
          {supplied} {asset} / {capacity} {asset} supplied
        </Typography>
      </Box>
    </Box>
  )
}

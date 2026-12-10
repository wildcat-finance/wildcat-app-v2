import * as React from "react"

import { Box, Typography } from "@mui/material"
import { SupportedChainId } from "@wildcatfi/wildcat-sdk"
import Link from "next/link"
import { useTranslation } from "react-i18next"

import { MarketStatusAndTermChip } from "@/components/@extended/MarketStatusAndTermChip"
import { BorrowerProfileChip } from "@/components/BorrowerProfileChip"
import { NetworkIcon } from "@/components/NetworkIcon"
import { COLORS } from "@/theme/colors"
import { buildBorrowerProfileHref, formatBps } from "@/utils/formatters"
import { getMarketStatusChip } from "@/utils/marketStatus"

import { SupplyProgressFillStyle, SupplyProgressTrackStyle } from "../style"

export type TrendingMarketDetailsProps = {
  marketName: string
  marketHref?: string
  borrower: string
  borrowerAddress: string
  asset: string
  chainId?: number
  suppliedPct: number
  supplied: string
  capacity: string
  status: ReturnType<typeof getMarketStatusChip>
  termLabel: string
  isMobile: boolean
  isRevolving?: boolean
  currentAprBips?: number
}

const AssetChip = ({
  asset,
  chainId,
  isMobile,
}: {
  asset: string
  chainId?: number
  isMobile: boolean
}) => (
  <Box
    sx={{
      width: "fit-content",
      display: "flex",
      alignItems: "center",
      gap: { xs: "2px", md: "4px" },
      padding: { xs: "0 6px 0 4px", md: "2px 7px 2px 5px" },
      borderRadius: { xs: "20px", md: "10px" },
      backgroundColor: { xs: COLORS.blackHaze, md: COLORS.whiteSmoke },
    }}
  >
    {chainId && (
      <NetworkIcon
        chainId={chainId as SupportedChainId}
        width={isMobile ? 10 : 11}
        height={isMobile ? 10 : 11}
      />
    )}
    <Typography
      variant="mobText3"
      sx={{
        fontSize: { xs: "11px", md: "10px" },
        lineHeight: { xs: "16px", md: "14px" },
      }}
    >
      {asset}
    </Typography>
  </Box>
)

export const TrendingMarketDetails = ({
  marketName,
  marketHref,
  borrower,
  borrowerAddress,
  asset,
  chainId,
  suppliedPct,
  supplied,
  capacity,
  status,
  termLabel,
  isMobile,
  isRevolving = false,
  currentAprBips,
  // Keeping an explicit block avoids re-indenting this large JSX tree.
  // eslint-disable-next-line arrow-body-style
}: TrendingMarketDetailsProps) => {
  const { t } = useTranslation()

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: { xs: "5px", md: "8px" },
        margin: { xs: "0 3px", md: 0 },
        padding: { xs: "14px 3px 8px", md: "16px 0 18px" },
        borderTop: { xs: `1px solid ${COLORS.iron}`, md: "none" },
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "4px",
        }}
      >
        {" "}
        <MarketStatusAndTermChip
          status={status}
          termLabel={termLabel}
          size={isMobile ? "small" : "default"}
        />
      </Box>

      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          gap: { xs: "6px", md: "8px" },
          marginTop: { xs: "5px", md: "3px" },
        }}
      >
        <Box sx={{ display: "flex", flexDirection: "column" }}>
          <Typography
            variant="mobText1"
            sx={{
              overflow: "hidden",
              fontSize: { xs: "14px", md: "13px" },
              fontWeight: 600,
              lineHeight: { xs: "20px", md: "18px" },
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {marketHref ? (
              <Link
                href={marketHref}
                style={{ color: "inherit", textDecoration: "none" }}
              >
                {marketName}
              </Link>
            ) : (
              marketName
            )}
          </Typography>
          {currentAprBips !== undefined &&
            (isRevolving ? (
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: "#18AC64",
                  fontVariantNumeric: "tabular-nums",
                  whiteSpace: "nowrap",
                }}
              >
                {t("marketList.lender.explore.aprNow", {
                  apr: formatBps(currentAprBips),
                })}
              </Typography>
            ) : (
              <Typography
                sx={{
                  fontSize: "11px",
                  lineHeight: "16px",
                  fontWeight: 500,
                  color: COLORS.blackRock,
                  opacity: 0.8,
                  fontVariantNumeric: "tabular-nums",
                  whiteSpace: "nowrap",
                }}
              >
                {t("marketList.lender.explore.aprShort", {
                  apr: formatBps(currentAprBips),
                })}
              </Typography>
            ))}
        </Box>
        <Box
          sx={{
            display: "flex",
            flexWrap: { xs: "wrap", md: "nowrap" },
            alignItems: "center",
            gap: { xs: "2px", md: "4px" },
          }}
        >
          <BorrowerProfileChip
            borrower={borrower}
            size={isMobile ? "medium" : "small"}
            href={buildBorrowerProfileHref(borrowerAddress, chainId)}
          />
          <AssetChip asset={asset} chainId={chainId} isMobile={isMobile} />
        </Box>
      </Box>

      <Box
        sx={{
          ...SupplyProgressTrackStyle,
          width: { xs: "auto", md: "100%" },
          margin: { xs: "11px 2px 0", md: "8px 0 0" },
        }}
      >
        <Box
          sx={{
            ...SupplyProgressFillStyle,
            width: `${Math.min(100, Math.max(0, suppliedPct))}%`,
          }}
        />
      </Box>

      <Typography
        variant="mobText3"
        sx={{
          color: { xs: COLORS.manate, md: COLORS.matteSilver },
          fontSize: { xs: "11px", md: "10px" },
          lineHeight: { xs: "16px", md: "14px" },
        }}
      >
        {t("marketList.shared.cards.supplied", {
          supplied,
          asset,
          capacity,
        })}
      </Typography>
    </Box>
  )
}

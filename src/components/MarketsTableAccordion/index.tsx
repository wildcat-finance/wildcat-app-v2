import * as React from "react"

import {
  Accordion,
  AccordionSummary,
  Box,
  Skeleton,
  Typography,
} from "@mui/material"
import { useTranslation } from "react-i18next"

import { COLORS } from "@/theme/colors"

import { MarketsTableAccordionProps } from "./interface"

export const MarketsTableAccordion = ({
  isOpen,
  isLoading,

  label,
  marketsLength,
  type,
  noMarketsTitle,
  noMarketsSubtitle,

  showNoFilteredMarkets,
  assetFilter,
  statusFilter,
  nameFilter,
  composableFilter = false,
  verifiedFilter = false,

  minContentWidth,

  hideSummary,

  children,
}: MarketsTableAccordionProps) => {
  const defaultFilters =
    assetFilter?.length === 0 &&
    statusFilter?.length === 0 &&
    nameFilter === "" &&
    !composableFilter &&
    !verifiedFilter

  const { t } = useTranslation()

  const content = (
    <>
      {isLoading && (
        <Box
          display="flex"
          flexDirection="column"
          padding="32px 16px"
          rowGap="8px"
        >
          <Skeleton
            height="52px"
            width="100%"
            sx={{ bgcolor: COLORS.athensGrey }}
          />
          <Skeleton
            height="52px"
            width="100%"
            sx={{ bgcolor: COLORS.athensGrey }}
          />
          <Skeleton
            height="52px"
            width="100%"
            sx={{ bgcolor: COLORS.athensGrey }}
          />
          <Skeleton
            height="52px"
            width="100%"
            sx={{ bgcolor: COLORS.athensGrey }}
          />
        </Box>
      )}

      {marketsLength === 0 &&
        !isLoading &&
        defaultFilters &&
        noMarketsTitle && (
          <Box display="flex" flexDirection="column" padding="24px 16px 12px">
            <Typography variant="title3" color={COLORS.blackRock}>
              {noMarketsTitle}
            </Typography>
            <Typography variant="text3" color={COLORS.santasGrey}>
              {noMarketsSubtitle}
            </Typography>
          </Box>
        )}

      {showNoFilteredMarkets &&
        marketsLength === 0 &&
        !isLoading &&
        !defaultFilters && (
          <Box display="flex" flexDirection="column" padding="24px 16px 12px">
            <Typography variant="text2" color={COLORS.santasGrey}>
              {t("marketList.shared.noMarkets.filter.beginning")} {type}{" "}
              {composableFilter &&
                t("marketList.shared.noMarkets.filter.composable")}{" "}
              {verifiedFilter &&
                t("marketList.shared.noMarkets.filter.verifiedOnly")}{" "}
              {statusFilter?.length !== 0 &&
                statusFilter?.map((status) => ` ${status.toLowerCase()}`)}{" "}
              {nameFilter === "" ? "" : nameFilter}{" "}
              {assetFilter?.length !== 0 &&
                `${assetFilter?.map((asset) => ` ${asset.name}`)}`}{" "}
              {t("marketList.shared.noMarkets.filter.ending")}
            </Typography>
          </Box>
        )}

      {!isLoading && marketsLength !== 0 && children}
    </>
  )

  const accordion = hideSummary ? (
    <Box
      sx={minContentWidth ? { minWidth: `${minContentWidth}px` } : undefined}
    >
      {content}
    </Box>
  ) : (
    <Accordion
      defaultExpanded={isOpen}
      sx={
        minContentWidth
          ? { minWidth: `${minContentWidth}px !important` }
          : undefined
      }
    >
      <AccordionSummary
        sx={
          minContentWidth
            ? { position: "sticky", left: 0, width: "100cqw" }
            : undefined
        }
      >
        <Box display="flex" columnGap="4px">
          <Typography variant="text3">{label}</Typography>
          <Typography variant="text3" sx={{ color: COLORS.santasGrey }}>
            {isLoading ? "Are Loading..." : marketsLength}
          </Typography>
        </Box>
      </AccordionSummary>
      {content}
    </Accordion>
  )

  if (!minContentWidth) return accordion

  return <Box sx={{ containerType: "inline-size" }}>{accordion}</Box>
}

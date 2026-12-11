import * as React from "react"

import { Box, Typography } from "@mui/material"
import { DataGrid, GridColDef, GridRowsProp } from "@mui/x-data-grid"
import type { Market } from "@wildcatfi/wildcat-sdk"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslation } from "react-i18next"

import { MarketStatusChip } from "@/components/@extended/MarketStatusChip"
import { MarketTypeChip } from "@/components/@extended/MarketTypeChip"
import { LenderMobileMarketItem } from "@/components/Mobile/MobileMarketCard"
import { MobileMarketList } from "@/components/Mobile/MobileMarketList"
import { TotalDebtHeader } from "@/components/TotalDebtHeader"
import { VerifiedOnlyChip } from "@/components/VerifiedOnly"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useVerifiedOnlyMarkets } from "@/hooks/useVerifiedOnlyMarkets"
import { ROUTES } from "@/routes"
import {
  statusComparator,
  tokenAmountComparator,
  typeComparator,
} from "@/utils/comparators"
import {
  buildMarketHref,
  formatSecsToHours,
  formatTokenWithCommas,
} from "@/utils/formatters"
import { getMarketTotalDebt } from "@/utils/marketDebt"
import { getMarketStatusChip } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"

import { MarketsBlockProps } from "./interface"
import { LinkCell } from "./style"

const EMPTY_MARKETS: Market[] = []

export const MarketsBlock = ({
  markets,
  isLoading,
  isDefaulted,
}: MarketsBlockProps) => {
  const { t } = useTranslation()
  const isMobile = useMobileResolution()
  const { chainId: selectedChainId } = useSelectedNetwork()
  const isVerifiedOnly = useVerifiedOnlyMarkets(
    selectedChainId,
    markets ?? EMPTY_MARKETS,
  )

  const pathname = usePathname()
  const marketLink = pathname.includes(ROUTES.borrower.profile)
    ? ROUTES.borrower.market
    : ROUTES.lender.market

  const rows: GridRowsProp<LenderMobileMarketItem> = (markets ?? []).map(
    (market) => {
      const {
        address,
        name,
        underlyingToken,
        annualInterestBips,
        maxTotalSupply,
        totalSupply,
        withdrawalBatchDuration,
        chainId,
      } = market

      const marketStatus = getMarketStatusChip(
        market,
        isDefaulted(market.address),
      )

      return {
        id: address,
        chainId,
        name,
        status: marketStatus,
        asset: underlyingToken.symbol,
        apr: annualInterestBips,
        term: getMarketTypeChip(market),
        debt: getMarketTotalDebt(market),
        deposited: totalSupply,
        capacity: maxTotalSupply,
        capacityLeft: maxTotalSupply.sub(totalSupply),
        withdrawalBatchDuration,
        verifiedOnly: isVerifiedOnly(market),
      }
    },
  )

  const columns: GridColDef[] = [
    {
      field: "name",
      headerName: t("borrowerProfile.profile.activeMarkets.table.name"),
      flex: 2,
      minWidth: 200,
      headerAlign: "left",
      align: "left",
      renderCell: (params) => (
        <Link
          href={buildMarketHref(params.row.id, params.row.chainId, marketLink)}
          style={{
            ...LinkCell,
            paddingRight: "16px",
            justifyContent: "center",
            flexDirection: "column",
            alignItems: "flex-start",
            gap: "6px",
            minWidth: 0,
          }}
        >
          <Typography
            variant="text3"
            sx={{
              display: "block",
              width: "100%",
              minWidth: 0,
              overflow: "hidden",
              whiteSpace: "nowrap",
              textOverflow: "ellipsis",
            }}
          >
            {params.value}
          </Typography>
        </Link>
      ),
    },
    {
      field: "status",
      headerName: t("borrowerProfile.profile.activeMarkets.table.status"),
      minWidth: 100,
      flex: 1,
      headerAlign: "left",
      align: "left",
      sortComparator: statusComparator,
      renderCell: (params) => (
        <Link
          href={buildMarketHref(params.row.id, params.row.chainId, marketLink)}
          style={{
            ...LinkCell,
            justifyContent: "flex-start",
          }}
        >
          <Box width="120px">
            <MarketStatusChip status={params.value} />
          </Box>
        </Link>
      ),
    },
    {
      field: "term",
      headerName: t("borrowerProfile.profile.activeMarkets.table.term"),
      minWidth: 100,
      flex: 1,
      headerAlign: "left",
      align: "left",
      sortComparator: typeComparator,
      renderCell: (params) => (
        <Link
          href={buildMarketHref(params.row.id, params.row.chainId, marketLink)}
          style={{
            ...LinkCell,
            justifyContent: "flex-start",
          }}
        >
          <Box
            minWidth="170px"
            display="flex"
            flexDirection="column"
            alignItems="flex-start"
            gap="4px"
          >
            <MarketTypeChip type="table" {...params.value} />
            {params.row.verifiedOnly && <VerifiedOnlyChip />}
          </Box>
        </Link>
      ),
    },
    {
      field: "asset",
      headerName: t("borrowerProfile.profile.activeMarkets.table.asset"),
      minWidth: 100,
      flex: 1,
      headerAlign: "right",
      align: "right",
      renderCell: (params) => (
        <Link
          href={buildMarketHref(params.row.id, params.row.chainId, marketLink)}
          style={{
            ...LinkCell,
            justifyContent: "flex-end",
          }}
        >
          {params.value}
        </Link>
      ),
    },
    {
      field: "withdrawalBatchDuration",
      headerName: t("dashboard.markets.tables.header.withdrawal"),
      minWidth: 100,
      flex: 1,
      headerAlign: "right",
      align: "right",
      renderCell: (params) => (
        <Link
          href={buildMarketHref(params.row.id, params.row.chainId, marketLink)}
          style={{
            ...LinkCell,
            justifyContent: "flex-end",
          }}
        >
          {formatSecsToHours(params.value, true)}
        </Link>
      ),
    },
    {
      field: "apr",
      type: "number",
      headerName: t("borrowerProfile.profile.activeMarkets.table.apr"),
      minWidth: 100,
      flex: 1,
      headerAlign: "right",
      align: "right",
      renderCell: (params) => (
        <Link
          href={buildMarketHref(params.row.id, params.row.chainId, marketLink)}
          style={{ ...LinkCell, justifyContent: "flex-end" }}
        >
          {`${params.value / 100}%`}
        </Link>
      ),
    },
    {
      field: "debt",
      headerName: t("borrowerProfile.profile.activeMarkets.table.debt"),
      renderHeader: () => (
        <TotalDebtHeader
          label={t("borrowerProfile.profile.activeMarkets.table.debt")}
        />
      ),
      flex: 1,
      minWidth: 100,
      headerAlign: "right",
      align: "right",
      sortComparator: tokenAmountComparator,
      renderCell: (params) => (
        <Link
          href={buildMarketHref(params.row.id, params.row.chainId, marketLink)}
          style={{ ...LinkCell, justifyContent: "flex-end" }}
        >
          {params.value
            ? formatTokenWithCommas(params.value, {
                withSymbol: false,
                fractionDigits: 2,
              })
            : "0"}
        </Link>
      ),
    },
  ]

  if (isMobile) {
    return <MobileMarketList markets={rows} isLoading={isLoading} />
  }

  return (
    <Box marginTop="32px" marginBottom="44px">
      <Typography variant="title3">
        {t("borrowerProfile.profile.activeMarkets.title")}
      </Typography>
      <DataGrid
        getRowHeight={() => "auto"}
        autoHeight
        sx={{
          marginTop: "12px",
          "& .MuiDataGrid-columnHeader": { padding: 0 },
          "& .MuiDataGrid-row": {
            minHeight: "66px !important",
            maxHeight: "66px !important",
          },
          "& .MuiDataGrid-cell": {
            padding: "0px",
            minHeight: "66px",
            height: "auto",
          },
        }}
        rows={rows}
        columns={columns}
      />
    </Box>
  )
}

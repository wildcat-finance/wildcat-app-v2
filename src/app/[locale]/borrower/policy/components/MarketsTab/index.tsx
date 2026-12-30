import { useState } from "react"

import { Box, Skeleton, TextField } from "@mui/material"
import { DataGrid, GridColDef, GridRowsProp } from "@mui/x-data-grid"
import { Market, TokenAmount } from "@wildcatfi/wildcat-sdk"
import Link from "next/link"
import { useTranslation } from "react-i18next"
import { useMeasure } from "react-use"

import { MarketStatusChip } from "@/components/@extended/MarketStatusChip"
import { MarketTypeChip } from "@/components/@extended/MarketTypeChip"
import { requiresDepositCredential } from "@/components/RoleProviders/providerData"
import { TotalDebtHeader } from "@/components/TotalDebtHeader"
import { useDefaultedMarkets } from "@/hooks/useDefaultedMarkets"
import { ROUTES } from "@/routes"
import { COLORS } from "@/theme/colors"
import { statusComparator, typeComparator } from "@/utils/comparators"
import {
  buildMarketHref,
  formatBps,
  formatTokenWithCommas,
} from "@/utils/formatters"
import { getMarketTotalDebt } from "@/utils/marketDebt"
import { getMarketStatusChip } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"

import { LinkCell } from "../../../components/MarketsTables/style"

export type MarketsTabProps = {
  markets: Market[]
  isLoading: boolean
}

export type MarketsTableModel = {
  id: string
  chainId?: number
  status: ReturnType<typeof getMarketStatusChip>
  type: ReturnType<typeof getMarketTypeChip>
  name: string
  asset: string
  gated?: boolean
  apr: number
  debt?: TokenAmount
}

export const MarketsTab = ({
  markets,
  isLoading: isMarketsLoading,
}: MarketsTabProps) => {
  const { t } = useTranslation()
  const [measure, { width }] = useMeasure<HTMLDivElement>()
  const compact = width > 0 && width < 820
  const [search, setSearch] = useState("")
  const term = search.trim().toLowerCase()
  const { isLoading: isDefaultsLoading, isDefaulted } = useDefaultedMarkets(
    markets[0]?.chainId,
  )
  const isLoading = isMarketsLoading || isDefaultsLoading

  const displayDebt = (debt?: TokenAmount) =>
    debt
      ? formatTokenWithCommas(debt, { withSymbol: false, fractionDigits: 2 })
      : "0"

  const marketLabel = ({ name, gated }: MarketsTableModel) => (
    <Box
      sx={{
        minWidth: 0,
        maxWidth: "100%",
        overflowWrap: "anywhere",
        whiteSpace: "normal",
      }}
    >
      <strong>{name}</strong>
      {gated !== undefined && (
        <Box sx={{ color: COLORS.blackRock07, fontSize: "12px" }}>
          {gated
            ? "Deposit credential required"
            : "No deposit credential required"}
        </Box>
      )}
    </Box>
  )

  const compactColumn: GridColDef<MarketsTableModel> = {
    field: "name",
    headerName: "Market",
    flex: 1,
    renderCell: ({ row }) => (
      <Link
        href={buildMarketHref(row.id, row.chainId, ROUTES.borrower.market)}
        style={{
          ...LinkCell,
          height: "auto",
          alignItems: "stretch",
          flexDirection: "column",
          gap: "6px",
          padding: "8px 0",
          whiteSpace: "normal",
          overflowWrap: "anywhere",
        }}
      >
        {marketLabel(row)}
        <Box display="flex" flexWrap="wrap" alignItems="center" gap="6px 10px">
          <MarketStatusChip status={row.status} />
          <MarketTypeChip {...row.type} />
        </Box>
        <span>
          {formatBps(row.apr)}% APR · {t("utils.marketDebt.totalDebt")}{" "}
          {displayDebt(row.debt)} {row.asset}
        </span>
      </Link>
    ),
  }

  const columns: GridColDef<MarketsTableModel>[] = [
    {
      field: "status",
      headerName: "Status",
      minWidth: 120,
      flex: 0.7,
      headerAlign: "left",
      align: "left",
      sortComparator: statusComparator,
      renderCell: (params) => (
        <Link
          href={buildMarketHref(
            params.row.id,
            params.row.chainId,
            ROUTES.borrower.market,
          )}
          style={{
            ...LinkCell,
            justifyContent: "flex-start",
          }}
        >
          <Box width="130px">
            <MarketStatusChip status={params.value} />
          </Box>
        </Link>
      ),
    },
    {
      field: "type",
      headerName: "Term",
      minWidth: 170,
      flex: 1,
      headerAlign: "left",
      align: "left",
      sortComparator: typeComparator,
      renderCell: (params) => (
        <Link
          href={buildMarketHref(
            params.row.id,
            params.row.chainId,
            ROUTES.borrower.market,
          )}
          style={{
            ...LinkCell,
            justifyContent: "flex-start",
          }}
        >
          <Box minWidth="170px">
            <MarketTypeChip {...params.value} />
          </Box>
        </Link>
      ),
    },
    {
      field: "name",
      headerName: "Market",
      flex: 3,
      minWidth: 208,
      headerAlign: "left",
      align: "left",
      renderCell: (params) => (
        <Link
          href={buildMarketHref(
            params.row.id,
            params.row.chainId,
            ROUTES.borrower.market,
          )}
          style={{
            ...LinkCell,
            justifyContent: "flex-start",
          }}
        >
          {marketLabel(params.row)}
        </Link>
      ),
    },
    {
      field: "asset",
      headerName: "Asset",
      minWidth: 95,
      headerAlign: "right",
      align: "right",
      flex: 1,
      renderCell: (params) => (
        <Link
          href={buildMarketHref(
            params.row.id,
            params.row.chainId,
            ROUTES.borrower.market,
          )}
          style={{ ...LinkCell, justifyContent: "flex-end" }}
        >
          {params.value}
        </Link>
      ),
    },
    {
      field: "debt",
      headerName: t("utils.marketDebt.totalDebt"),
      renderHeader: () => <TotalDebtHeader />,
      minWidth: 110,
      headerAlign: "right",
      align: "right",
      flex: 1.5,
      renderCell: (params) => (
        <Link
          href={buildMarketHref(
            params.row.id,
            params.row.chainId,
            ROUTES.borrower.market,
          )}
          style={{ ...LinkCell, justifyContent: "flex-end" }}
        >
          {displayDebt(params.value)}
        </Link>
      ),
    },
    {
      field: "apr",
      headerName: "APR",
      minWidth: 102,
      flex: 1,
      headerAlign: "right",
      align: "right",
      renderCell: (params) => (
        <Link
          href={buildMarketHref(
            params.row.id,
            params.row.chainId,
            ROUTES.borrower.market,
          )}
          style={{ ...LinkCell, justifyContent: "flex-end" }}
        >
          {`${formatBps(params.value)}%`}
        </Link>
      ),
    },
  ]

  const rows: GridRowsProp<MarketsTableModel> = markets
    .filter((market) =>
      [market.name, market.address, market.underlyingToken.symbol].some(
        (value) => value.toLowerCase().includes(term),
      ),
    )
    .map((market) => {
      const { address, name, underlyingToken, annualInterestBips } = market

      const marketStatus = getMarketStatusChip(market, isDefaulted(address))
      const marketType = getMarketTypeChip(market)

      return {
        id: address,
        chainId: market.chainId,
        status: marketStatus,
        type: marketType,
        name,
        asset: underlyingToken.symbol,
        gated: requiresDepositCredential(market),
        apr: annualInterestBips,
        debt: getMarketTotalDebt(market),
      }
    })

  return (
    <Box ref={measure} sx={{ width: "100%" }}>
      <div className="sectionTools">
        <TextField
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          type="search"
          size="small"
          placeholder="Search by market, token or address"
          sx={{ width: "300px" }}
          inputProps={{ "aria-label": "Search markets" }}
        />
      </div>
      {isLoading && (
        <Box
          display="flex"
          flexDirection="column"
          rowGap="8px"
          marginTop="16px"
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
      {!isLoading && !rows.length && (
        <div className="empty">
          {term
            ? "No markets match your search"
            : "No markets use this policy yet"}
        </div>
      )}
      {!isLoading && rows.length > 0 && (
        <DataGrid
          className="policyGrid"
          aria-label="Policy markets"
          disableRowSelectionOnClick
          hideFooter={rows.length <= 15}
          pageSizeOptions={[15, 30, 60]}
          initialState={{ pagination: { paginationModel: { pageSize: 15 } } }}
          rows={rows}
          columns={compact ? [compactColumn] : columns}
          getRowHeight={() => "auto"}
          columnHeaderHeight={40}
          rowHeight={56}
        />
      )}
    </Box>
  )
}

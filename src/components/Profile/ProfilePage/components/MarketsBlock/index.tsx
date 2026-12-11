import * as React from "react"

import { Box, Typography } from "@mui/material"
import { DataGrid, GridColDef, GridRowsProp } from "@mui/x-data-grid"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslation } from "react-i18next"

import { DataGridSx } from "@/app/[locale]/borrower/components/MarketsSection/сomponents/MarketsTables/style"
import { useLenderMarketsContext } from "@/app/[locale]/lender/context"
import { MarketStatusChip } from "@/components/@extended/MarketStatusChip"
import { MarketTypeChip } from "@/components/@extended/MarketTypeChip"
import { MobileMarketList } from "@/components/Mobile/MobileMarketList"
import { TotalDebtHeader } from "@/components/TotalDebtHeader"
import { VerifiedOnlyChip } from "@/components/VerifiedOnly"
import { useMobileResolution } from "@/hooks/useMobileResolution"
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
import { getDisplayLenderAprBips } from "@/utils/marketApr"
import { getMarketTotalDebt } from "@/utils/marketDebt"
import { getMarketImplementationType } from "@/utils/marketImplementation"
import { getMarketStatusChip } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"
import { isBorrowerContextPath } from "@/utils/profileRoutes"

import { MarketsBlockProps } from "./interface"
import { LinkCell } from "./style"

export const MarketsBlock = ({
  markets,
  isLoading,
  mobileSort,
  isDefaulted,
}: MarketsBlockProps) => {
  const { isVerifiedOnlyMarket } = useLenderMarketsContext()
  const { t } = useTranslation()
  const isMobile = useMobileResolution()

  const pathname = usePathname()
  const marketLink = isBorrowerContextPath(pathname)
    ? ROUTES.borrower.market
    : ROUTES.lender.market

  const rows: GridRowsProp = (markets ?? [])
    .filter((market) => !market.isClosed || isDefaulted?.(market.address))
    .map((market) => {
      const {
        address: marketAddress,
        name,
        underlyingToken,
        maxTotalSupply,
        totalSupply,
        withdrawalBatchDuration,
        chainId,
      } = market

      const marketStatus = getMarketStatusChip(
        market,
        isDefaulted?.(market.address),
      )
      const capRaw = maxTotalSupply.raw
      const utilisation =
        capRaw === BigInt(0)
          ? 0
          : Number((totalSupply.raw * BigInt(10000)) / capRaw) / 100

      return {
        id: marketAddress,
        implementationType: getMarketImplementationType(market),
        chainId,
        name,
        verifiedOnly:
          marketLink === ROUTES.lender.market && isVerifiedOnlyMarket(market),
        status: marketStatus,
        asset: underlyingToken.symbol,
        apr: getDisplayLenderAprBips(market),
        term: getMarketTypeChip(market),
        debt: getMarketTotalDebt(market),
        capacity: maxTotalSupply,
        capacityLeft: maxTotalSupply.sub(totalSupply),
        utilisation,
        withdrawalBatchDuration,
        borrower: undefined,
        borrowerAddress: undefined,
      }
    })

  const columns: GridColDef[] = [
    {
      field: "name",
      headerName: t("common.fields.marketName"),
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
      headerName: t("common.fields.status"),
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
      headerName: t("common.fields.term"),
      minWidth: 120,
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
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: "4px",
            }}
          >
            <MarketTypeChip type="table" {...params.value} />
            {params.row.verifiedOnly && <VerifiedOnlyChip />}
          </Box>
        </Link>
      ),
    },
    {
      field: "asset",
      headerName: t("common.fields.asset"),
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
          <Typography variant="text3">{params.value}</Typography>
        </Link>
      ),
    },
    {
      field: "withdrawalBatchDuration",
      headerName: t("marketList.shared.tables.header.withdrawal"),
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
          <Typography variant="text3">
            {formatSecsToHours(params.value, true)}
          </Typography>
        </Link>
      ),
    },
    {
      field: "apr",
      type: "number",
      headerName: t("common.fields.lenderApr"),
      minWidth: 100,
      flex: 1,
      headerAlign: "right",
      align: "right",
      renderCell: (params) => (
        <Link
          href={buildMarketHref(params.row.id, params.row.chainId, marketLink)}
          style={{ ...LinkCell, justifyContent: "flex-end" }}
        >
          <Typography variant="text3">{`${params.value / 100}%`}</Typography>
        </Link>
      ),
    },
    {
      field: "debt",
      headerName: t("common.fields.totalDebt"),
      renderHeader: () => <TotalDebtHeader />,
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
          <Typography variant="text3">
            {params.value
              ? formatTokenWithCommas(params.value, {
                  withSymbol: false,
                  fractionDigits: 2,
                })
              : "0"}
          </Typography>
        </Link>
      ),
    },
  ]

  if (isMobile && mobileSort) {
    return (
      <MobileMarketList
        markets={rows as Parameters<typeof MobileMarketList>[0]["markets"]}
        isLoading={!!isLoading}
        sort={mobileSort}
      />
    )
  }

  if (isMobile) {
    const uniqueAssets = new Set(rows.map((r) => r.asset)).size
    return (
      <MobileMarketList
        markets={rows as Parameters<typeof MobileMarketList>[0]["markets"]}
        isLoading={!!isLoading}
        variant="borrower-context"
        groupByAsset={uniqueAssets > 1}
        enableToolbar
      />
    )
  }

  return (
    <Box sx={{ width: "100%", minWidth: 0, overflowX: "auto" }}>
      <DataGrid
        disableVirtualization
        hideFooter
        disableColumnMenu
        disableRowSelectionOnClick
        sx={{ ...DataGridSx, padding: 0 }}
        rows={rows}
        columns={columns}
        columnHeaderHeight={40}
      />
    </Box>
  )
}

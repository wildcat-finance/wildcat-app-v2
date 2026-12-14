import * as React from "react"

import { Box, Button, Typography } from "@mui/material"
import { DataGrid, GridRenderCellParams, GridRowsProp } from "@mui/x-data-grid"
import { TokenAmount } from "@wildcatfi/wildcat-sdk"
import Link from "next/link"
import { useTranslation } from "react-i18next"

import {
  MarketsTablesProps,
  TypeSafeColDef,
} from "@/app/[locale]/borrower/components/MarketsSection/сomponents/MarketsTables/interface"
import { DataGridSx } from "@/app/[locale]/borrower/components/MarketsSection/сomponents/MarketsTables/style"
import { LinkCell } from "@/app/[locale]/borrower/components/MarketsTables/style"
import { MarketStatusChip } from "@/components/@extended/MarketStatusChip"
import { MarketTypeChip } from "@/components/@extended/MarketTypeChip"
import {
  getAdsCellProps,
  getAdsTooltipComponent,
} from "@/components/AdsBanners/adsHelpers"
import { AprChip } from "@/components/AprChip"
import { MarketsTableAccordion } from "@/components/MarketsTableAccordion"
import { TotalDebtHeader } from "@/components/TotalDebtHeader"
import { VerifiedOnlyChip } from "@/components/VerifiedOnly"
import { useDefaultedMarkets } from "@/hooks/useDefaultedMarkets"
import { ROUTES } from "@/routes"
import { BorrowerMarketDashboardTabs } from "@/store/slices/borrowerDashboardSlice/borrowerDashboardSlice"
import {
  statusComparator,
  tokenAmountComparator,
  typeComparator,
} from "@/utils/comparators"
import {
  buildMarketHref,
  formatBps,
  formatSecsToHours,
  formatTokenWithCommas,
} from "@/utils/formatters"
import { getDisplayLenderAprBips } from "@/utils/marketApr"
import { getMarketTotalDebt } from "@/utils/marketDebt"
import { getMarketStatusChip, MarketStatus } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"

export type BorrowerActiveMarketsTableModel = {
  id: string
  chainId: number
  status: ReturnType<typeof getMarketStatusChip>
  term: ReturnType<typeof getMarketTypeChip>
  name: string
  apr: number
  asset: string
  capacityLeft: TokenAmount
  debt: TokenAmount | undefined
  borrowable: TokenAmount
  withdrawalBatchDuration: number
  repay: boolean
  verifiedOnly: boolean
}

export const BorrowerActiveMarketsTables = ({
  marketAccounts,
  isLoading,
  isVerifiedOnly,
  verifiedOnly,
  filters,
  tab,
}: MarketsTablesProps & {
  tab:
    | BorrowerMarketDashboardTabs.DEFAULTED
    | BorrowerMarketDashboardTabs.DEPOSITED
    | BorrowerMarketDashboardTabs.NON_DEPOSITED
}) => {
  const { t } = useTranslation()

  const { isDefaulted } = useDefaultedMarkets()

  const rows: GridRowsProp<BorrowerActiveMarketsTableModel> =
    marketAccounts.map((account) => {
      const { market } = account

      const {
        address,
        name,
        underlyingToken,
        annualInterestBips,
        borrowableAssets,
        maxTotalSupply,
        totalSupply,
        withdrawalBatchDuration,
        chainId,
      } = market

      const marketStatus = getMarketStatusChip(market, isDefaulted(address))
      const marketType = getMarketTypeChip(market)

      return {
        id: address,
        chainId,
        status: marketStatus,
        term: marketType,
        name,
        asset: underlyingToken.symbol,
        apr: getDisplayLenderAprBips(market),
        borrowable: borrowableAssets,
        debt: getMarketTotalDebt(market),
        capacityLeft: maxTotalSupply.sub(totalSupply),
        withdrawalBatchDuration,
        repay: !market.isClosed && market.outstandingDebt.gt(0),
        verifiedOnly: isVerifiedOnly(market),
      }
    })

  const depositedMarkets = rows.filter(
    (market) => !market.borrowable.raw.isZero() || !market.debt?.raw.isZero(),
  )

  const nonDepositedMarkets = rows.filter(
    (market) =>
      market.borrowable.raw.isZero() &&
      market.status.status === MarketStatus.HEALTHY,
  )

  const isDefaultedTab = tab === BorrowerMarketDashboardTabs.DEFAULTED

  const columns: TypeSafeColDef<BorrowerActiveMarketsTableModel>[] = [
    {
      field: "name",
      headerName: t("common.fields.marketName"),
      flex: 2,
      minWidth: 200,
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
          <Box
            sx={{
              minWidth: "170px",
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
      field: "apr",
      headerName: t("common.fields.apr"),
      minWidth: 100,
      flex: 1,
      headerAlign: "right",
      align: "right",
      renderCell: (params) => {
        const adsComponent = getAdsTooltipComponent(
          params.row.chainId,
          params.row.id,
          formatBps(params.value),
        )
        const adsCellProps = getAdsCellProps(params.row.chainId, params.row.id)

        return (
          <Link
            href={buildMarketHref(
              params.row.id,
              params.row.chainId,
              ROUTES.borrower.market,
            )}
            style={{ ...LinkCell, justifyContent: "flex-end" }}
          >
            <AprChip
              isBonus={!!adsCellProps}
              baseApr={formatBps(params.value)}
              icons={adsCellProps?.icons}
              adsComponent={adsComponent}
            />
          </Link>
        )
      },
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
          href={buildMarketHref(
            params.row.id,
            params.row.chainId,
            ROUTES.borrower.market,
          )}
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
      headerName: t("marketList.shared.tables.header.withdrawal"),
      minWidth: 100,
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
          style={{
            ...LinkCell,
            justifyContent: "flex-end",
          }}
        >
          {formatSecsToHours(params.value, true)}
        </Link>
      ),
    },
    isDefaultedTab
      ? {
          field: "capacityLeft",
          headerName: t("marketList.shared.tables.header.capacity"),
          minWidth: 100,
          flex: 1,
          headerAlign: "right",
          align: "right",
          sortComparator: tokenAmountComparator,
          renderCell: (
            params: GridRenderCellParams<
              BorrowerActiveMarketsTableModel,
              TokenAmount
            >,
          ) => (
            <Link
              href={buildMarketHref(
                params.row.id,
                params.row.chainId,
                ROUTES.borrower.market,
              )}
              style={{ ...LinkCell, justifyContent: "flex-end" }}
            >
              {params.value && params.value.gt(0)
                ? formatTokenWithCommas(params.value, {
                    withSymbol: false,
                    fractionDigits: 2,
                    compact: true,
                  })
                : "0"}
            </Link>
          ),
        }
      : {
          field: "borrowable",
          headerName: t("common.fields.borrowable"),
          minWidth: 100,
          flex: 1,
          headerAlign: "right",
          align: "right",
          sortComparator: tokenAmountComparator,
          renderCell: (
            params: GridRenderCellParams<
              BorrowerActiveMarketsTableModel,
              TokenAmount
            >,
          ) => (
            <Link
              href={buildMarketHref(
                params.row.id,
                params.row.chainId,
                ROUTES.borrower.market,
              )}
              style={{ ...LinkCell, justifyContent: "flex-end" }}
            >
              {params.value
                ? formatTokenWithCommas(params.value, {
                    withSymbol: false,
                    fractionDigits: 2,
                    compact: true,
                  })
                : "0"}
            </Link>
          ),
        },
    {
      field: "debt",
      headerName: t("common.fields.totalDebt"),
      renderHeader: () => (
        <TotalDebtHeader label={t("common.fields.totalDebt")} />
      ),
      minWidth: 100,
      flex: 1,
      headerAlign: "right",
      align: "right",
      sortComparator: tokenAmountComparator,
      renderCell: (params) => (
        <Link
          href={buildMarketHref(
            params.row.id,
            params.row.chainId,
            ROUTES.borrower.market,
          )}
          style={{ ...LinkCell, justifyContent: "flex-end" }}
        >
          {params.value
            ? formatTokenWithCommas(params.value, {
                withSymbol: false,
                fractionDigits: 2,
                compact: true,
              })
            : "0"}
        </Link>
      ),
    },
    ...(isDefaultedTab
      ? [
          {
            field: "repay",
            sortable: false,
            headerName: "",
            width: 96,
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
                <Button
                  size="small"
                  variant="contained"
                  color="secondary"
                  disabled={!params.row.repay}
                >
                  {t("marketDetails.borrower.modals.repay.repay")}
                </Button>
              </Link>
            ),
          } satisfies TypeSafeColDef<BorrowerActiveMarketsTableModel>,
        ]
      : []),
  ]

  const tabTables = {
    [BorrowerMarketDashboardTabs.DEFAULTED]: {
      label: t("marketDetails.defaults.tab"),
      rows,
    },
    [BorrowerMarketDashboardTabs.DEPOSITED]: {
      label: t("marketList.borrower.active.deposited"),
      rows: depositedMarkets,
    },
    [BorrowerMarketDashboardTabs.NON_DEPOSITED]: {
      label: t("marketList.borrower.active.nonDeposited"),
      rows: nonDepositedMarkets,
    },
  }

  const { label: tabLabel, rows: tabMarkets } = tabTables[tab]

  let noMarketsTitle = t("common.states.noActiveMarkets")
  let noMarketsSubtitle: string | undefined = t(
    "marketList.shared.noMarkets.active.borrowerSubtitle",
  )
  if (verifiedOnly) {
    noMarketsTitle = t("marketDetails.lender.kyc.noVerifiedMarkets")
    noMarketsSubtitle = undefined
  } else if (isDefaultedTab) {
    noMarketsTitle = t("marketDetails.defaults.noMarkets.title")
    noMarketsSubtitle = t("marketDetails.defaults.noMarkets.subtitle")
  }

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        flex: "1 1 0",
        minHeight: 0,
        width: "100%",
        overflow: "auto",
        overflowY: "auto",
        marginTop: "16px",
        paddingBottom: "26px",
      }}
    >
      <MarketsTableAccordion
        label={tabLabel}
        marketsLength={tabMarkets.length}
        isLoading={isLoading}
        isOpen
        hideSummary
        noMarketsTitle={noMarketsTitle}
        noMarketsSubtitle={noMarketsSubtitle}
        nameFilter={filters.nameFilter}
        assetFilter={filters.assetFilter}
        statusFilter={filters.statusFilter}
        showNoFilteredMarkets
      >
        <DataGrid
          disableVirtualization
          sx={DataGridSx}
          getRowHeight={
            tab === BorrowerMarketDashboardTabs.NON_DEPOSITED
              ? () => "auto"
              : undefined
          }
          rows={tabMarkets}
          columns={columns}
          columnHeaderHeight={40}
        />
      </MarketsTableAccordion>
    </Box>
  )
}

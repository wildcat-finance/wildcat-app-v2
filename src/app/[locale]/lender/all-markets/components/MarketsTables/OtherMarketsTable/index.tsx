import { useEffect, useMemo } from "react"
import * as React from "react"

import { Box, Button, Typography } from "@mui/material"
import {
  DataGrid,
  GridRow,
  GridRowProps,
  GridRenderCellParams,
  GridRowsProp,
} from "@mui/x-data-grid"
import { TokenAmount } from "@wildcatfi/wildcat-sdk"
import Link from "next/link"
import { useTranslation } from "react-i18next"

import { TypeSafeColDef } from "@/app/[locale]/borrower/components/MarketsSection/сomponents/MarketsTables/interface"
import { LinkCell } from "@/app/[locale]/borrower/components/MarketsTables/style"
import { useLenderMarketsContext } from "@/app/[locale]/lender/context"
import { MarketStatusChip } from "@/components/@extended/MarketStatusChip"
import { MarketTypeChip } from "@/components/@extended/MarketTypeChip"
import {
  getAdsCellProps,
  getAdsTooltipComponent,
} from "@/components/AdsBanners/adsHelpers"
import { AprChip } from "@/components/AprChip"
import { BorrowerProfileChip } from "@/components/BorrowerProfileChip"
import {
  COMPOSABLE_GRID_RESIZE_THROTTLE_MS,
  ComposableChipCell,
  ComposableExpansionProvider,
  ComposableRowPanel,
  ComposableUnavailableState,
} from "@/components/Destinations"
import { MarketsTableAccordion } from "@/components/MarketsTableAccordion"
import { MobileMarketList } from "@/components/Mobile/MobileMarketList"
import { TablePagination } from "@/components/TablePagination"
import { TotalDebtHeader } from "@/components/TotalDebtHeader"
import {
  isVerificationAction,
  VerificationActionButton,
  VerifiedOnlyChip,
} from "@/components/VerifiedOnly"
import { useCurrentNetwork } from "@/hooks/useCurrentNetwork"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import {
  useKycMarkets,
  useVerifiedOnlyMarkets,
} from "@/hooks/useVerifiedOnlyMarkets"
import { isDestinationsUnconfirmed } from "@/lib/destinations/freshness"
import { useLenderVerificationStatus } from "@/providers/lenderVerificationContext"
import { ROUTES } from "@/routes"
import { useAppSelector } from "@/store/hooks"
import { LenderAllMarketsTab } from "@/store/slices/lenderDashboardSlice/lenderDashboardSlice"
import {
  statusComparator,
  tokenAmountComparator,
  typeComparator,
} from "@/utils/comparators"
import { getGridMinWidth } from "@/utils/dataGrid"
import {
  buildMarketHref,
  formatBps,
  formatSecsToHours,
  formatTokenWithCommas,
  trimAddress,
} from "@/utils/formatters"
import { getMarketTotalDebt } from "@/utils/marketDebt"
import {
  getLenderMarketAction,
  getKnownMarketOnboardingMode,
  LenderMarketAction,
  MarketOnboardingMode,
} from "@/utils/marketOnboarding"
import { getMarketStatusChip, MarketStatus } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"

import { OtherMarketsTableModel, OtherMarketsTableProps } from "./interface"
import { DATA_GRID_SIDE_PADDING, DataGridSx } from "../style"

const COMPOSABLE_COLUMN_WIDTH = 136
const ACTION_COLUMN_WIDTH = 89

const MarketLinkRow = (props: GridRowProps) => (
  <>
    <Link
      href={buildMarketHref(props.row.id, props.row.chainId)}
      style={{ display: "contents", color: "inherit" }}
      tabIndex={-1}
    >
      <GridRow {...props} />
    </Link>
    <ComposableRowPanel
      rowId={props.row.id}
      marketSymbol={props.row.marketTokenSymbol}
      aprBips={props.row.apr}
      dividerBelow
    />
  </>
)

const clickableGridSx = {
  ...DataGridSx,
  "& .MuiDataGrid-row": {
    minHeight: "66px !important",
    maxHeight: "66px !important",
    cursor: "pointer",
  },
}

export const OtherMarketsTable = ({
  marketAccounts,
  onboardingByMarket,
  borrowers,
  isLoading,
  filters,
  destinations,
  mobileHeader,
}: OtherMarketsTableProps) => {
  const { markets: destinationsByMarket } = destinations
  const { t } = useTranslation()
  const isMobile = useMobileResolution()
  const {
    marketAccounts: allMarketAccounts,
    defaults: {
      isDefaulted,
      defaultedMarketsOfBorrower,
      isError: isDefaultsError,
    },
    hasUnavailableWrappedPositions,
  } = useLenderMarketsContext()

  const allMarketsTab = useAppSelector(
    (state) => state.lenderDashboard.allMarketsTab,
  )
  const isDefaultedTab = allMarketsTab === LenderAllMarketsTab.DEFAULTED
  const verificationState = useLenderVerificationStatus()
  const { targetChainId } = useCurrentNetwork()
  const marketList = useMemo(
    () => allMarketAccounts.map((account) => account.market),
    [allMarketAccounts],
  )
  const isVerifiedOnly = useVerifiedOnlyMarkets(targetChainId, marketList)
  const usesKyc = useKycMarkets(targetChainId, marketList)

  const rows: GridRowsProp<OtherMarketsTableModel> = marketAccounts.map(
    (account) => {
      const { market } = account

      const {
        address,
        name,
        borrower: borrowerAddress,
        underlyingToken,
        annualInterestBips,
        maxTotalSupply,
        totalSupply,
        withdrawalBatchDuration,
        chainId,
      } = market

      const borrower = borrowers.find(
        (b) => b.address.toLowerCase() === borrowerAddress.toLowerCase(),
      )
      const borrowerName = borrower
        ? borrower.alias || borrower.name
        : trimAddress(borrowerAddress)

      const marketStatus = getMarketStatusChip(market, isDefaulted(address))
      const marketType = getMarketTypeChip(market)

      return {
        id: address,
        status: marketStatus,
        term: marketType,
        name,
        borrower: borrowerName,
        borrowerAddress,
        borrowerDefaultedCount:
          defaultedMarketsOfBorrower(borrowerAddress).length,
        asset: underlyingToken.symbol,
        apr: annualInterestBips,
        withdrawalBatchDuration,
        debt: getMarketTotalDebt(market),
        capacity: maxTotalSupply,
        capacityLeft: maxTotalSupply.sub(totalSupply),
        onboardingMode: getKnownMarketOnboardingMode(
          market.version,
          market.address,
          onboardingByMarket,
        ),
        depositStatus: account.depositAvailability,
        button: address,
        chainId,
        destinationsCount:
          destinationsByMarket[address.toLowerCase()]?.length ?? 0,
        marketTokenSymbol: market.marketToken.symbol,
        verifiedOnly: isVerifiedOnly(market),
        usesKyc: usesKyc(market),
        stateSource: account.stateSource,
      }
    },
  )

  const showComposableColumn = !isDefaultedTab

  const defaulted = rows.filter(
    (market) => market.status.status === MarketStatus.DEFAULTED,
  )
  const liveRows = rows.filter(
    (market) => market.status.status !== MarketStatus.DEFAULTED,
  )

  const terminated = liveRows.filter((market) => {
    const account = marketAccounts.find((a) => a.market.address === market.id)
    return account?.market.isClosed
  })

  const activeRows = liveRows.filter((market) => {
    const account = marketAccounts.find((a) => a.market.address === market.id)
    return !account?.market.isClosed
  })

  const selfOnboard = activeRows.filter(
    (market) => market.onboardingMode === MarketOnboardingMode.SelfOnboard,
  )
  const manual = activeRows.filter(
    (market) => market.onboardingMode === MarketOnboardingMode.BorrowerApproval,
  )

  const tabTables = {
    [LenderAllMarketsTab.SELF_ONBOARD]: {
      rows: selfOnboard,
      label: t("dashboard.markets.tables.other.selfOnboard"),
    },
    [LenderAllMarketsTab.MANUAL]: {
      rows: manual,
      label: t("dashboard.markets.tables.other.manual"),
    },
    [LenderAllMarketsTab.TERMINATED]: {
      rows: terminated,
      label: t("dashboard.markets.tables.other.terminated"),
    },
    [LenderAllMarketsTab.DEFAULTED]: {
      rows: defaulted,
      label: t("defaultedMarkets.tab"),
    },
  }
  const { rows: matchingRows, label: tabLabel } = tabTables[allMarketsTab]
  const tabRows = filters.composableOnly
    ? matchingRows.filter((row) => row.destinationsCount > 0)
    : matchingRows
  const composableUnavailable =
    !!filters.composableOnly &&
    tabRows.length === 0 &&
    matchingRows.length > 0 &&
    isDestinationsUnconfirmed(destinations)

  const allColumns: TypeSafeColDef<OtherMarketsTableModel>[] = [
    {
      field: "name",
      headerName: t("dashboard.markets.tables.header.name"),
      flex: 2.5,
      minWidth: 200,
      headerAlign: "left",
      align: "left",
      renderCell: (params) => (
        <Box
          sx={{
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

          {params.row.borrowerAddress ? (
            <Link
              href={`${ROUTES.lender.profile}/${params.row.borrowerAddress}`}
              prefetch={false}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
              style={{ display: "flex", textDecoration: "none" }}
            >
              <BorrowerProfileChip
                borrower={params.row.borrower}
                defaultedMarketsCount={params.row.borrowerDefaultedCount}
              />
            </Link>
          ) : (
            <BorrowerProfileChip
              borrower={params.row.borrower}
              defaultedMarketsCount={params.row.borrowerDefaultedCount}
            />
          )}
        </Box>
      ),
    },
    {
      field: "status",
      headerName: t("dashboard.markets.tables.header.status"),
      minWidth: 100,
      flex: 1,
      headerAlign: "left",
      align: "left",
      sortComparator: statusComparator,
      renderCell: (params) => (
        <Box
          sx={{
            ...LinkCell,
            justifyContent: "flex-start",
          }}
        >
          <Box width="120px">
            <MarketStatusChip status={params.value} />
          </Box>
        </Box>
      ),
    },
    {
      field: "term",
      headerName: t("dashboard.markets.tables.header.term"),
      minWidth: 120,
      flex: 1,
      headerAlign: "left",
      align: "left",
      sortComparator: typeComparator,
      renderCell: (params) => (
        <Box
          sx={{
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
        </Box>
      ),
    },
    {
      field: "apr",
      headerName: t("dashboard.markets.tables.header.apr"),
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
          <Box sx={{ ...LinkCell, justifyContent: "flex-end" }}>
            <AprChip
              isBonus={!!adsCellProps}
              baseApr={formatBps(params.value)}
              icons={adsCellProps?.icons}
              adsComponent={adsComponent}
            />
          </Box>
        )
      },
    },
    {
      field: "withdrawalBatchDuration",
      headerName: t("dashboard.markets.tables.header.withdrawal"),
      minWidth: 100,
      flex: 1,
      headerAlign: "right",
      align: "right",
      renderCell: (params) => (
        <Box
          sx={{
            ...LinkCell,
            justifyContent: "flex-end",
          }}
        >
          {formatSecsToHours(params.value, true)}
        </Box>
      ),
    },
    {
      field: "asset",
      headerName: t("dashboard.markets.tables.header.asset"),
      minWidth: 112,
      flex: 0.5,
      headerAlign: "right",
      align: "right",
      renderCell: (params) => (
        <Box
          sx={{
            ...LinkCell,
            justifyContent: "flex-end",
          }}
        >
          {params.value}
        </Box>
      ),
    },
    {
      field: "capacityLeft",
      headerName: t("dashboard.markets.tables.header.capacity"),
      minWidth: 100,
      flex: 1,
      headerAlign: "right",
      align: "right",
      sortComparator: tokenAmountComparator,
      renderCell: (
        params: GridRenderCellParams<OtherMarketsTableModel, TokenAmount>,
      ) => (
        <Box
          sx={{
            ...LinkCell,
            justifyContent: "flex-end",
          }}
        >
          {params.value && params.value.gt(0)
            ? formatTokenWithCommas(params.value, {
                withSymbol: false,
                fractionDigits: 2,
                compact: true,
              })
            : "0"}
        </Box>
      ),
    },
    {
      field: "debt",
      headerName: t("dashboard.markets.tables.header.debt"),
      renderHeader: () => (
        <TotalDebtHeader label={t("dashboard.markets.tables.header.debt")} />
      ),
      minWidth: 100,
      flex: 1,
      headerAlign: "right",
      align: "right",
      sortComparator: tokenAmountComparator,
      renderCell: (params) => (
        <Box sx={{ ...LinkCell, justifyContent: "flex-end" }}>
          {params.value
            ? formatTokenWithCommas(params.value, {
                withSymbol: false,
                fractionDigits: 2,
                compact: true,
              })
            : "0"}
        </Box>
      ),
    },
    ...(showComposableColumn
      ? [
          {
            field: "destinationsCount",
            headerName: t("destinations.column"),
            width: COMPOSABLE_COLUMN_WIDTH,
            headerAlign: "right",
            align: "right",
            sortable: true,
            renderCell: (
              params: GridRenderCellParams<OtherMarketsTableModel, number>,
            ) => (
              <ComposableChipCell
                rowId={params.row.id}
                count={params.row.destinationsCount}
              />
            ),
          } satisfies TypeSafeColDef<OtherMarketsTableModel>,
        ]
      : []),
    {
      sortable: false,
      field: "button",
      headerName: "",
      ...(showComposableColumn
        ? { width: ACTION_COLUMN_WIDTH }
        : { minWidth: 100, flex: 1 }),
      headerAlign: "right",
      align: "right",
      renderCell: (params) => {
        const action = getLenderMarketAction(
          params.row.onboardingMode,
          params.row.depositStatus,
          {
            usesKyc: params.row.usesKyc,
            state: verificationState,
            stateSource: params.row.stateSource,
          },
        )

        return (
          <Box sx={{ ...LinkCell, justifyContent: "flex-end" }}>
            {action === LenderMarketAction.Deposit && (
              <Button
                size="small"
                variant="contained"
                color="secondary"
                onClick={(e: React.MouseEvent) => e.stopPropagation()}
              >
                {t("dashboard.markets.tables.other.depositBTN")}
              </Button>
            )}
            {action === LenderMarketAction.RequestAccess && (
              <Link
                href={`${ROUTES.lender.profile}/${params.row.borrowerAddress}`}
                prefetch={false}
                onClick={(e: React.MouseEvent) => e.stopPropagation()}
                style={{ textDecoration: "none" }}
              >
                <Button size="small" variant="contained" color="secondary">
                  {t("dashboard.markets.tables.other.requestBTN")}
                </Button>
              </Link>
            )}
            {(action === LenderMarketAction.DepositUnavailable ||
              action === LenderMarketAction.Unavailable) && (
              <Button
                size="small"
                variant="contained"
                color="secondary"
                disabled
              >
                {action === LenderMarketAction.DepositUnavailable
                  ? t("dashboard.markets.tables.other.depositBTN")
                  : "Unavailable"}
              </Button>
            )}
            {isVerificationAction(action) && (
              <VerificationActionButton action={action} />
            )}
          </Box>
        )
      },
    },
  ]
  const columns =
    isDefaultedTab || allMarketsTab === LenderAllMarketsTab.TERMINATED
      ? allColumns.filter((column) => column.field !== "button")
      : allColumns

  const gridMinWidth = getGridMinWidth(columns, 2 * DATA_GRID_SIDE_PADDING)

  const [paginationModel, setPaginationModel] = React.useState({
    pageSize: 50,
    page: 0,
  })

  const {
    assetFilter,
    statusFilter,
    nameFilter,
    withdrawalCycleFilter,
    composableOnly,
    verifiedOnly,
  } = filters

  useEffect(() => {
    setPaginationModel((prevState) => ({ ...prevState, page: 0 }))
  }, [
    allMarketsTab,
    assetFilter,
    statusFilter,
    nameFilter,
    withdrawalCycleFilter,
    composableOnly,
    verifiedOnly,
  ])

  let noMarketsTitle = t("dashboard.markets.noMarkets.explore.title")
  let noMarketsSubtitle: string | undefined = t(
    "dashboard.markets.noMarkets.explore.subtitle",
  )
  if (isDefaultedTab && isDefaultsError) {
    noMarketsTitle = t("defaultedMarkets.unavailable.title")
    noMarketsSubtitle = t("defaultedMarkets.unavailable.subtitle")
  } else if (isDefaultedTab) {
    noMarketsTitle = t("defaultedMarkets.noMarkets.title")
    noMarketsSubtitle = t("defaultedMarkets.noMarkets.subtitle")
  }

  const showDefaultedEmpty =
    isDefaultedTab &&
    (isDefaultsError ||
      (nameFilter === "" &&
        assetFilter.length === 0 &&
        statusFilter.length === 0 &&
        !withdrawalCycleFilter?.length))

  if (!isLoading && hasUnavailableWrappedPositions && !tabRows.length) {
    return isMobile ? mobileHeader ?? null : null
  }

  if (isMobile) {
    return (
      <MobileMarketList
        key={allMarketsTab}
        markets={tabRows}
        isLoading={isLoading}
        header={mobileHeader}
        destinationsByMarket={isDefaultedTab ? undefined : destinationsByMarket}
        resetKey={JSON.stringify([
          allMarketsTab,
          nameFilter,
          assetFilter.map((asset) => asset.id),
          statusFilter,
          withdrawalCycleFilter?.map((cycle) => cycle.id),
          composableOnly,
          verifiedOnly,
        ])}
        emptyTitle={showDefaultedEmpty ? noMarketsTitle : undefined}
        emptySubtitle={showDefaultedEmpty ? noMarketsSubtitle : undefined}
        emptyState={
          composableUnavailable ? (
            <ComposableUnavailableState
              compact
              onRetry={destinations.refetch}
              retrying={destinations.isFetching}
              sx={{ padding: "24px 12px" }}
            />
          ) : undefined
        }
      />
    )
  }

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "calc(100vh - 250px)",
        width: "100%",
        overflow: "auto",
        overflowY: "auto",
        marginTop: "16px",
        paddingBottom: "26px",
      }}
    >
      <ComposableExpansionProvider destinations={destinations}>
        <MarketsTableAccordion
          hideSummary
          minContentWidth={gridMinWidth}
          label={tabLabel}
          marketsLength={tabRows.length}
          isLoading={isLoading}
          isOpen
          nameFilter={filters.nameFilter}
          assetFilter={filters.assetFilter}
          statusFilter={filters.statusFilter}
          composableFilter={composableOnly}
          verifiedFilter={verifiedOnly}
          showNoFilteredMarkets
          noMarketsTitle={noMarketsTitle}
          noMarketsSubtitle={noMarketsSubtitle}
          emptyState={
            composableUnavailable ? (
              <ComposableUnavailableState
                onRetry={destinations.refetch}
                retrying={destinations.isFetching}
                sx={{ padding: "24px 16px 12px" }}
              />
            ) : undefined
          }
        >
          <DataGrid
            disableVirtualization
            sx={clickableGridSx}
            rowHeight={66}
            resizeThrottleMs={COMPOSABLE_GRID_RESIZE_THROTTLE_MS}
            rows={tabRows}
            columns={columns}
            columnHeaderHeight={40}
            paginationModel={paginationModel}
            onPaginationModelChange={setPaginationModel}
            pageSizeOptions={[50]}
            slots={{
              row: MarketLinkRow,
              pagination: TablePagination,
            }}
            hideFooter={tabRows.length <= paginationModel.pageSize}
          />
        </MarketsTableAccordion>
      </ComposableExpansionProvider>
    </Box>
  )
}

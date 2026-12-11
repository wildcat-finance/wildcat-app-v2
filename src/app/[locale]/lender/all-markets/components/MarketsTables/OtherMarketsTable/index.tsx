import { useEffect } from "react"
import * as React from "react"

import { Chip, Box, Button, Typography } from "@mui/material"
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
} from "@/components/Destinations"
import { MarketsTableAccordion } from "@/components/MarketsTableAccordion"
import { MarketDirectoryList } from "@/components/Mobile/MobileMarketList/MarketDirectoryList"
import { TablePagination } from "@/components/TablePagination"
import { TotalDebtHeader } from "@/components/TotalDebtHeader"
import {
  isVerificationAction,
  VerificationActionButton,
  VerifiedOnlyChip,
} from "@/components/VerifiedOnly"
import { useMarketHref } from "@/hooks/useMarketHref"
import { useMobileResolution } from "@/hooks/useMobileResolution"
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
  buildBorrowerProfileHref,
  formatBps,
  formatSecsToHours,
  formatTokenWithCommas,
  trimAddress,
} from "@/utils/formatters"
import {
  getDisplayLenderAprBips,
  isRevolvingAprMarket,
} from "@/utils/marketApr"
import {
  acceptsKycForDeposit,
  hasBorrowerAccessPath,
} from "@/utils/marketCapabilities"
import { getMarketTotalDebt } from "@/utils/marketDebt"
import {
  getLenderMarketAction,
  getKnownMarketOnboardingMode,
  isManualMarketListBucket,
  isSelfOnboardMarketListBucket,
  LenderMarketAction,
} from "@/utils/marketOnboarding"
import { getMarketStatusChip, MarketStatus } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"

import { OtherMarketsTableModel, OtherMarketsTableProps } from "./interface"
import { DATA_GRID_SIDE_PADDING, DataGridSx } from "../style"

const COMPOSABLE_COLUMN_WIDTH = 136
const ACTION_COLUMN_WIDTH = 89

const MarketLinkRow = (props: GridRowProps) => {
  const buildMarketHref = useMarketHref()
  return (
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
}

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
  const verification = useLenderVerificationStatus()
  const isMobile = useMobileResolution()
  const {
    isVerifiedOnlyMarket,
    defaults: {
      isDefaulted,
      defaultedMarketsOfBorrower,
      isError: isDefaultsError,
    },
  } = useLenderMarketsContext()

  const allMarketsTab = useAppSelector(
    (state) => state.lenderDashboard.allMarketsTab,
  )
  const isDefaultedTab = allMarketsTab === LenderAllMarketsTab.DEFAULTED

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
      const isRevolving = isRevolvingAprMarket(market)
      const periodicConfig = market.periodicHooksConfig
      const periodicSchedule =
        periodicConfig?.periodDuration &&
        periodicConfig?.withdrawalWindowDuration
          ? {
              withdrawalWindowDuration: periodicConfig.withdrawalWindowDuration,
              periodDuration: periodicConfig.periodDuration,
            }
          : undefined

      return {
        id: address,
        status: marketStatus,
        term: marketType,
        name,
        verifiedOnly: isVerifiedOnlyMarket(market),
        borrower: borrowerName,
        borrowerAddress,
        borrowerDefaultedCount:
          defaultedMarketsOfBorrower(borrowerAddress).length,
        asset: underlyingToken.symbol,
        apr: getDisplayLenderAprBips(market),
        isRevolving,
        maxAprBips: isRevolving ? market.annualInterestBips : undefined,
        periodicSchedule,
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
        acceptsKyc: acceptsKycForDeposit(market),
        canRequestFromBorrower: hasBorrowerAccessPath(market),
        button: address,
        chainId,
        destinationsCount:
          destinationsByMarket[address.toLowerCase()]?.length ?? 0,
        marketTokenSymbol: market.marketToken.symbol,
      }
    },
  )

  const showComposableColumn = destinations.showDestinations && !isDefaultedTab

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

  const selfOnboard = activeRows.filter((market) =>
    isSelfOnboardMarketListBucket(market.onboardingMode, market.verifiedOnly),
  )
  const manual = activeRows.filter((market) =>
    isManualMarketListBucket(market.onboardingMode, market.verifiedOnly),
  )

  const tabTables = {
    [LenderAllMarketsTab.SELF_ONBOARD]: {
      rows: selfOnboard,
      label: t("marketList.shared.tables.other.selfOnboard"),
    },
    [LenderAllMarketsTab.MANUAL]: {
      rows: manual,
      label: t("marketList.shared.tables.other.manual"),
    },
    [LenderAllMarketsTab.TERMINATED]: {
      rows: terminated,
      label: t("marketList.shared.tables.other.terminated"),
    },
    [LenderAllMarketsTab.DEFAULTED]: {
      rows: defaulted,
      label: t("marketDetails.defaults.tab"),
    },
  }
  const { rows: tabRows, label: tabLabel } = tabTables[allMarketsTab]

  const allColumns: TypeSafeColDef<OtherMarketsTableModel>[] = [
    {
      field: "name",
      headerName: t("common.fields.marketName"),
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
              href={buildBorrowerProfileHref(
                params.row.borrowerAddress,
                params.row.chainId,
              )}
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
      headerName: t("common.fields.status"),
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
      headerName: t("common.fields.term"),
      minWidth: 100,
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
      headerName: t("marketList.shared.tables.header.withdrawal"),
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
      headerName: t("common.fields.asset"),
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
      headerName: t("marketList.shared.tables.header.capacity"),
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
            headerName: t("marketDetails.destinations.column"),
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
          params.row.acceptsKyc,
          params.row.canRequestFromBorrower,
          { verifiedOnly: params.row.verifiedOnly, state: verification },
        )

        return (
          <Box sx={{ ...LinkCell, justifyContent: "flex-end" }}>
            {isVerificationAction(action) && (
              <VerificationActionButton action={action} />
            )}
            {action === LenderMarketAction.Deposit && (
              <Button
                size="small"
                variant="contained"
                color="secondary"
                onClick={(e: React.MouseEvent) => e.stopPropagation()}
              >
                {t("marketList.shared.tables.other.depositBTN")}
              </Button>
            )}
            {action === LenderMarketAction.ViewAccess && (
              <Chip
                size="small"
                title={t("marketDetails.lender.kyc.viewAccess")}
                label={t("marketDetails.lender.kyc.accessDetails")}
              />
            )}
            {action === LenderMarketAction.RequestAccess && (
              <Link
                href={buildBorrowerProfileHref(
                  params.row.borrowerAddress,
                  params.row.chainId,
                )}
                prefetch={false}
                onClick={(e: React.MouseEvent) => e.stopPropagation()}
                style={{ textDecoration: "none" }}
              >
                <Button size="small" variant="contained" color="secondary">
                  {t("marketList.shared.tables.other.requestBTN")}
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
                  ? t("marketList.shared.tables.other.depositBTN")
                  : "Unavailable"}
              </Button>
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

  let noMarketsTitle = t("marketList.lender.explore.noMarkets.title")
  let noMarketsSubtitle: string | undefined = t(
    "marketList.lender.explore.noMarkets.subtitle",
  )
  if (verifiedOnly) {
    noMarketsTitle = t("marketDetails.lender.kyc.noVerifiedMarkets")
    noMarketsSubtitle = undefined
  } else if (composableOnly) {
    noMarketsTitle = t("marketDetails.destinations.noComposableMarkets")
    noMarketsSubtitle = undefined
  } else if (isDefaultedTab && isDefaultsError) {
    noMarketsTitle = t("marketDetails.defaults.unavailable.title")
    noMarketsSubtitle = t("marketDetails.defaults.unavailable.subtitle")
  } else if (isDefaultedTab) {
    noMarketsTitle = t("marketDetails.defaults.noMarkets.title")
    noMarketsSubtitle = t("marketDetails.defaults.noMarkets.subtitle")
  }

  const showDefaultedEmpty =
    isDefaultedTab &&
    (isDefaultsError ||
      (nameFilter === "" &&
        assetFilter.length === 0 &&
        statusFilter.length === 0 &&
        !withdrawalCycleFilter?.length))

  if (isMobile) {
    return (
      <MarketDirectoryList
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
        emptyTitle={
          verifiedOnly || composableOnly || showDefaultedEmpty
            ? noMarketsTitle
            : undefined
        }
        emptySubtitle={showDefaultedEmpty ? noMarketsSubtitle : undefined}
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
          showNoFilteredMarkets
          noMarketsTitle={noMarketsTitle}
          noMarketsSubtitle={noMarketsSubtitle}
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

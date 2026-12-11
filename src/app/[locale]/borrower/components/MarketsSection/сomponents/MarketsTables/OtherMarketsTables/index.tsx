import { useEffect } from "react"
import * as React from "react"

import { Box, Typography } from "@mui/material"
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
import { useBorrowerNames } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import { MarketStatusChip } from "@/components/@extended/MarketStatusChip"
import { MarketTypeChip } from "@/components/@extended/MarketTypeChip"
import {
  getAdsCellProps,
  getAdsTooltipComponent,
} from "@/components/AdsBanners/adsHelpers"
import { AprChip } from "@/components/AprChip"
import { BorrowerProfileChip } from "@/components/BorrowerProfileChip"
import { MarketsTableAccordion } from "@/components/MarketsTableAccordion"
import { TablePagination } from "@/components/TablePagination"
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
  trimAddress,
} from "@/utils/formatters"
import { getDisplayLenderAprBips } from "@/utils/marketApr"
import { getMarketTotalDebt } from "@/utils/marketDebt"
import {
  getKnownMarketOnboardingMode,
  isManualMarketListBucket,
  isSelfOnboardMarketListBucket,
  MarketOnboardingByAddress,
  MarketOnboardingMode,
} from "@/utils/marketOnboarding"
import { getMarketStatusChip } from "@/utils/marketStatus"
import { getMarketTypeChip } from "@/utils/marketType"

export type OtherMarketsTableModel = {
  id: string
  chainId: number
  status: ReturnType<typeof getMarketStatusChip>
  term: ReturnType<typeof getMarketTypeChip>
  name: string
  borrower: string | undefined
  borrowerAddress: string
  borrowerDefaultedCount: number
  asset: string
  apr: number
  debt: TokenAmount | undefined
  capacityLeft: TokenAmount
  withdrawalBatchDuration: number
  onboardingMode: MarketOnboardingMode | undefined
  borrowable: TokenAmount
  verifiedOnly: boolean
}

export const OtherMarketsTables = ({
  marketAccounts,
  onboardingByMarket,
  isLoading,
  isVerifiedOnly,
  verifiedOnly,
  filters,
  tab,
}: MarketsTablesProps & {
  onboardingByMarket: MarketOnboardingByAddress
  tab:
    | BorrowerMarketDashboardTabs.SELF_ONBOARD
    | BorrowerMarketDashboardTabs.MANUAL
    | BorrowerMarketDashboardTabs.OTHER_TERMINATED
    | BorrowerMarketDashboardTabs.OTHER_DEFAULTED
}) => {
  const { t } = useTranslation()

  const { data: borrowers } = useBorrowerNames()
  const {
    isDefaulted,
    defaultedMarketsOfBorrower,
    isError: isDefaultsError,
  } = useDefaultedMarkets()

  const rows: GridRowsProp<OtherMarketsTableModel> = marketAccounts.map(
    (account) => {
      const { market } = account

      const {
        address,
        name,
        borrower: borrowerAddress,
        underlyingToken,
        annualInterestBips,
        borrowableAssets,
        maxTotalSupply,
        totalSupply,
        withdrawalBatchDuration,
        chainId,
      } = market

      const borrower = (borrowers ?? []).find(
        (b) => b.address.toLowerCase() === borrowerAddress.toLowerCase(),
      )
      const borrowerName = borrower
        ? borrower.alias || borrower.name
        : trimAddress(borrowerAddress)

      const marketStatus = getMarketStatusChip(market, isDefaulted(address))
      const marketType = getMarketTypeChip(market)

      return {
        id: address,
        chainId,
        status: marketStatus,
        term: marketType,
        name,
        borrowerAddress,
        borrower: borrowerName,
        borrowerDefaultedCount:
          defaultedMarketsOfBorrower(borrowerAddress).length,
        asset: underlyingToken.symbol,
        apr: getDisplayLenderAprBips(market),
        capacityLeft: maxTotalSupply.sub(totalSupply),
        borrowable: borrowableAssets,
        debt: getMarketTotalDebt(market),
        withdrawalBatchDuration,
        onboardingMode: getKnownMarketOnboardingMode(
          market.version,
          market.address,
          onboardingByMarket,
        ),
        verifiedOnly: isVerifiedOnly(market),
      }
    },
  )

  const defaulted = rows.filter((market) => isDefaulted(market.id))

  const terminated = rows.filter((market) => {
    const account = marketAccounts.find((a) => a.market.address === market.id)
    return account?.market.isClosed && !isDefaulted(market.id)
  })

  const activeRows = rows.filter((market) => {
    const account = marketAccounts.find((a) => a.market.address === market.id)
    return !account?.market.isClosed && !isDefaulted(market.id)
  })

  const selfOnboard = activeRows.filter((market) =>
    isSelfOnboardMarketListBucket(market.onboardingMode, market.verifiedOnly),
  )
  const manual = activeRows.filter((market) =>
    isManualMarketListBucket(market.onboardingMode, market.verifiedOnly),
  )

  const columns: TypeSafeColDef<OtherMarketsTableModel>[] = [
    {
      field: "name",
      headerName: t("common.fields.marketName"),
      flex: 2.5,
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

          <Link
            href={`${ROUTES.borrower.profile}/${params.row.borrowerAddress}`}
            style={{ display: "flex", textDecoration: "none" }}
          >
            <BorrowerProfileChip
              borrower={params.row.borrower}
              defaultedMarketsCount={params.row.borrowerDefaultedCount}
            />
          </Link>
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
    {
      field: "borrowable",
      headerName: t("common.fields.borrowable"),
      minWidth: 100,
      flex: 1,
      headerAlign: "right",
      align: "right",
      sortComparator: tokenAmountComparator,
      renderCell: (
        params: GridRenderCellParams<OtherMarketsTableModel, TokenAmount>,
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
        <Link
          href={buildMarketHref(
            params.row.id,
            params.row.chainId,
            ROUTES.borrower.market,
          )}
          style={{
            textDecoration: "none",
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            color: "inherit",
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
  ]

  const tabTables = {
    [BorrowerMarketDashboardTabs.SELF_ONBOARD]: {
      label: t("marketList.shared.tables.other.selfOnboard"),
      rows: selfOnboard,
    },
    [BorrowerMarketDashboardTabs.MANUAL]: {
      label: t("marketList.shared.tables.other.manual"),
      rows: manual,
    },
    [BorrowerMarketDashboardTabs.OTHER_TERMINATED]: {
      label: t("marketList.shared.tables.other.terminated"),
      rows: terminated,
    },
    [BorrowerMarketDashboardTabs.OTHER_DEFAULTED]: {
      label: t("marketDetails.defaults.tab"),
      rows: defaulted,
    },
  }

  const isDefaultedTab = tab === BorrowerMarketDashboardTabs.OTHER_DEFAULTED

  let noMarketsTitle = t("marketList.lender.explore.noMarkets.title")
  let noMarketsSubtitle: string | undefined = t(
    "marketList.lender.explore.noMarkets.subtitle",
  )
  if (verifiedOnly) {
    noMarketsTitle = t("marketDetails.lender.kyc.noVerifiedMarkets")
    noMarketsSubtitle = undefined
  } else if (isDefaultedTab && isDefaultsError) {
    noMarketsTitle = t("marketDetails.defaults.unavailable.title")
    noMarketsSubtitle = t("marketDetails.defaults.unavailable.subtitle")
  } else if (isDefaultedTab) {
    noMarketsTitle = t("marketDetails.defaults.noMarkets.title")
    noMarketsSubtitle = t("marketDetails.defaults.noMarkets.subtitle")
  }

  const { label: tabLabel, rows: tabRows } = tabTables[tab]

  const [paginationModel, setPaginationModel] = React.useState({
    pageSize: 50,
    page: 0,
  })

  const { assetFilter, statusFilter, nameFilter, withdrawalCycleFilter } =
    filters

  useEffect(() => {
    setPaginationModel((prevState) => ({ ...prevState, page: 0 }))
  }, [
    tab,
    assetFilter,
    statusFilter,
    nameFilter,
    withdrawalCycleFilter,
    verifiedOnly,
  ])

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
        marketsLength={tabRows.length}
        isLoading={isLoading}
        isOpen
        hideSummary
        nameFilter={filters.nameFilter}
        assetFilter={filters.assetFilter}
        statusFilter={filters.statusFilter}
        showNoFilteredMarkets
        noMarketsTitle={noMarketsTitle}
        noMarketsSubtitle={noMarketsSubtitle}
      >
        <DataGrid
          disableVirtualization
          sx={DataGridSx}
          getRowHeight={() => "auto"}
          rows={tabRows}
          columns={columns}
          columnHeaderHeight={40}
          paginationModel={paginationModel}
          onPaginationModelChange={setPaginationModel}
          pageSizeOptions={[50]}
          slots={{
            pagination: TablePagination,
          }}
          hideFooter={tabRows.length <= paginationModel.pageSize}
        />
      </MarketsTableAccordion>
    </Box>
  )
}

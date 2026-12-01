"use client"

import { useEffect, useMemo, useState } from "react"

import { Box, Button, Skeleton, Tab, Tabs, Typography } from "@mui/material"
import { DataGrid } from "@mui/x-data-grid"
import { useTranslation } from "react-i18next"

import { MarketWithdrawalRequetstCell } from "@/app/[locale]/borrower/market/[address]/components/MarketAuthorisedLenders/style"
import { Alert } from "@/components/Alert"
import { LinkGroup } from "@/components/LinkComponent"
import { TablePagination } from "@/components/TablePagination"
import { LENDER_TYPE_LABEL_KEYS } from "@/config/lender-kyc"
import { useBlockExplorer } from "@/hooks/useBlockExplorer"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { LenderKycApiError } from "@/lib/lenderKyc/apiClient"
import { COLORS } from "@/theme/colors"
import { dayjs } from "@/utils/dayjs"
import { trimAddress } from "@/utils/formatters"

import { LenderKycFilter, LenderKycTableRow, TypeSafeColDef } from "./interface"
import {
  buildLenderKycCsv,
  downloadCsv,
  formatCsvUtcDateTime,
  formatUtcDateTime,
  matchesFilter,
} from "./utils"
import { useOpsLenderKyc } from "../../hooks/useOpsLenderKyc"

const FILTER_LABEL_KEYS: Record<LenderKycFilter, string> = {
  all: "admin.ops.lenderKyc.filters.all",
  withDetails: "admin.ops.lenderKyc.filters.withDetails",
}

const FILTERS = Object.keys(FILTER_LABEL_KEYS) as LenderKycFilter[]

const EMPTY_STATE_KEYS = {
  empty: {
    title: "admin.ops.lenderKyc.empty.title",
    subtitle: "admin.ops.lenderKyc.empty.subtitle",
  },
  filteredEmpty: {
    title: "admin.ops.lenderKyc.filteredEmpty.title",
    subtitle: "admin.ops.lenderKyc.filteredEmpty.subtitle",
  },
} as const

const CellText = ({
  value,
  muted,
}: {
  value: string | undefined
  muted?: boolean
}) => (
  <Typography
    variant="text3"
    color={muted ? COLORS.santasGrey : COLORS.blackRock}
    sx={{
      width: "100%",
      paddingRight: "12px",
      overflow: "hidden",
      textOverflow: "ellipsis",
    }}
  >
    {value}
  </Typography>
)

const MessageBlock = ({
  title,
  subtitle,
}: {
  title: string
  subtitle: string
}) => (
  <Box display="flex" flexDirection="column" padding="24px 16px 12px">
    <Typography variant="title3" color={COLORS.blackRock}>
      {title}
    </Typography>
    <Typography variant="text3" color={COLORS.santasGrey}>
      {subtitle}
    </Typography>
  </Box>
)

export const LenderKycTable = () => {
  const { t } = useTranslation()
  const { getAddressUrl } = useBlockExplorer()
  const { stringID: networkId } = useSelectedNetwork()
  const {
    data,
    isLoading,
    isError,
    error,
    errorUpdateCount,
    dataUpdatedAt,
    isForbidden,
  } = useOpsLenderKyc()
  const [lastError, setLastError] = useState<unknown>()

  useEffect(() => {
    if (error) setLastError(error)
  }, [error])
  const [filter, setFilter] = useState<LenderKycFilter>("all")
  const [paginationModel, setPaginationModel] = useState({
    pageSize: 50,
    page: 0,
  })

  useEffect(() => {
    setPaginationModel((previous) => ({ ...previous, page: 0 }))
  }, [filter])

  const notProvided = t("admin.ops.lenderKyc.values.notProvided")
  const unreadable = t("admin.ops.lenderKyc.values.unreadable")
  const missingDetailsLabel = (row: LenderKycTableRow) =>
    row.detailsUnreadable ? unreadable : notProvided

  const liveData = isForbidden ? undefined : data
  const loadFailed = !liveData && errorUpdateCount > 0
  const isStale = isError && !!liveData
  const showSkeleton = isLoading && errorUpdateCount === 0
  const isStorageUnavailable =
    lastError instanceof LenderKycApiError && lastError.status === 503

  const rows: LenderKycTableRow[] = useMemo(
    () =>
      (liveData ?? [])
        .filter((row) => matchesFilter(row, filter))
        .map((row) => ({
          ...row,
          id: row.address,
          name: row.details?.fullName || undefined,
          email: row.details?.email || undefined,
          company: row.details?.companyName || undefined,
          lenderType: row.details?.lenderTypes.length
            ? row.details.lenderTypes
                .map((type) => t(LENDER_TYPE_LABEL_KEYS[type]))
                .join(", ")
            : undefined,
        })),
    [liveData, filter, t],
  )

  const emptyState =
    EMPTY_STATE_KEYS[liveData?.length ? "filteredEmpty" : "empty"]

  const columns: TypeSafeColDef<LenderKycTableRow>[] = [
    {
      field: "address",
      headerName: t("admin.ops.lenderKyc.columns.wallet"),
      minWidth: 176,
      flex: 1,
      sortable: false,
      renderCell: ({ value }) => (
        <Box sx={MarketWithdrawalRequetstCell}>
          <Typography sx={{ minWidth: "92px" }} variant="text3">
            {trimAddress(value)}
          </Typography>
          <LinkGroup linkValue={getAddressUrl(value)} copyValue={value} />
        </Box>
      ),
    },
    {
      field: "firstSignedAt",
      headerName: t("admin.ops.lenderKyc.columns.firstSigned"),
      minWidth: 150,
      flex: 1,
      renderCell: ({ value }) => <CellText value={formatUtcDateTime(value)} />,
    },
    {
      field: "lastSignedAt",
      headerName: t("admin.ops.lenderKyc.columns.lastSigned"),
      minWidth: 150,
      flex: 1,
      renderCell: ({ value }) => <CellText value={formatUtcDateTime(value)} />,
    },
    {
      field: "termsLabel",
      headerName: t("admin.ops.lenderKyc.columns.termsVersion"),
      minWidth: 110,
      flex: 0.6,
      renderCell: ({ value }) => <CellText value={value} />,
    },
    {
      field: "name",
      headerName: t("admin.ops.lenderKyc.columns.name"),
      minWidth: 130,
      flex: 1,
      renderCell: ({ value, row }) => (
        <CellText value={value ?? missingDetailsLabel(row)} muted={!value} />
      ),
    },
    {
      field: "email",
      headerName: t("admin.ops.lenderKyc.columns.email"),
      minWidth: 190,
      flex: 1,
      renderCell: ({ value, row }) => (
        <CellText value={value ?? missingDetailsLabel(row)} muted={!value} />
      ),
    },
    {
      field: "company",
      headerName: t("admin.ops.lenderKyc.columns.company"),
      minWidth: 130,
      flex: 1,
      renderCell: ({ value, row }) => (
        <CellText value={value ?? missingDetailsLabel(row)} muted={!value} />
      ),
    },
    {
      field: "lenderType",
      headerName: t("admin.ops.lenderKyc.columns.lenderType"),
      minWidth: 200,
      flex: 1.5,
      renderCell: ({ value }) => (
        <CellText value={value ?? notProvided} muted={!value} />
      ),
    },
  ]

  const handleExport = () => {
    const headers = [
      t("admin.ops.lenderKyc.columns.wallet"),
      t("admin.ops.lenderKyc.columns.firstSigned"),
      t("admin.ops.lenderKyc.columns.lastSigned"),
      t("admin.ops.lenderKyc.columns.termsVersion"),
      t("admin.ops.lenderKyc.columns.name"),
      t("admin.ops.lenderKyc.columns.email"),
      t("admin.ops.lenderKyc.columns.company"),
      t("admin.ops.lenderKyc.columns.lenderType"),
    ]
    const csvRows = rows.map((row) => [
      row.address,
      formatCsvUtcDateTime(row.firstSignedAt),
      formatCsvUtcDateTime(row.lastSignedAt),
      row.termsLabel,
      row.name ?? (row.detailsUnreadable ? unreadable : ""),
      row.email ?? (row.detailsUnreadable ? unreadable : ""),
      row.company ?? (row.detailsUnreadable ? unreadable : ""),
      row.lenderType ?? "",
    ])
    downloadCsv(
      `lender-verifications-${networkId}-${filter}-${dayjs
        .utc()
        .format("YYYY-MM-DD")}.csv`,
      buildLenderKycCsv(headers, csvRows),
    )
  }

  return (
    <Box
      data-hj-suppress
      sx={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        gap: "20px",
        marginTop: "32px",
        paddingBottom: "32px",
      }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        <Typography variant="title3" color={COLORS.blackRock}>
          {t("admin.ops.lenderKyc.title")}
        </Typography>
        <Typography variant="text3" color={COLORS.manate}>
          {t("admin.ops.lenderKyc.description")}
        </Typography>
      </Box>

      {isForbidden ? (
        <MessageBlock
          title={t("admin.ops.lenderKyc.noAccess.title")}
          subtitle={t("admin.ops.lenderKyc.noAccess.subtitle")}
        />
      ) : (
        <>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <Tabs
              value={filter}
              onChange={(_, value: LenderKycFilter) => setFilter(value)}
              className="contained"
              sx={{ height: "40px" }}
            >
              {FILTERS.map((item) => (
                <Tab
                  key={item}
                  value={item}
                  label={t(FILTER_LABEL_KEYS[item])}
                  className="contained"
                  sx={{ padding: "6px 16px" }}
                />
              ))}
            </Tabs>
            <Button
              variant="contained"
              size="small"
              disabled={!rows.length || isError}
              onClick={handleExport}
              sx={{ height: "32px" }}
            >
              {t("admin.ops.lenderKyc.exportCsv")}
            </Button>
          </Box>

          {showSkeleton && (
            <Box display="flex" flexDirection="column" rowGap="8px">
              {["first", "second", "third", "fourth"].map((key) => (
                <Skeleton
                  key={key}
                  height="52px"
                  width="100%"
                  sx={{ bgcolor: COLORS.athensGrey }}
                />
              ))}
            </Box>
          )}

          {isStale && (
            <Alert
              color="amber"
              variant="text3"
              sx={{ maxWidth: "none" }}
              text={t("admin.ops.lenderKyc.staleData", {
                time: formatUtcDateTime(new Date(dataUpdatedAt).toISOString()),
              })}
            />
          )}

          {loadFailed && (
            <MessageBlock
              title={t("admin.ops.lenderKyc.loadError.title")}
              subtitle={t(
                isStorageUnavailable
                  ? "admin.ops.lenderKyc.loadError.storageSubtitle"
                  : "admin.ops.lenderKyc.loadError.subtitle",
              )}
            />
          )}

          {!showSkeleton && !loadFailed && !rows.length && (
            <MessageBlock
              title={t(emptyState.title)}
              subtitle={t(emptyState.subtitle)}
            />
          )}

          {!showSkeleton && !!rows.length && (
            <DataGrid
              sx={{
                overflow: "auto",
                maxWidth: "calc(100vw - 267px)",
                "& .MuiDataGrid-cell": {
                  minHeight: "52px",
                  height: "auto",
                  cursor: "default",
                  display: "flex",
                  alignItems: "center",
                },
              }}
              rows={rows}
              columns={columns}
              columnHeaderHeight={40}
              getRowHeight={() => "auto"}
              disableRowSelectionOnClick
              paginationModel={paginationModel}
              onPaginationModelChange={setPaginationModel}
              pageSizeOptions={[50]}
              slots={{ pagination: TablePagination }}
              hideFooter={rows.length <= paginationModel.pageSize}
            />
          )}
        </>
      )}
    </Box>
  )
}

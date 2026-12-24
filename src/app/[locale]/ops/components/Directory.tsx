import { Fragment, type ReactNode, useRef, useState } from "react"

import { Box, Button, TextField, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"
import { getAddress, isAddress, zeroAddress, type Address } from "viem"

import { directoryIconProps } from "@/app/[locale]/admin/style"
import Chevron from "@/assets/icons/downArrow_icon.svg"
import Search from "@/assets/icons/search_icon.svg"
import { LinkGroup } from "@/components/LinkComponent"
import { useBlockExplorer } from "@/hooks/useBlockExplorer"
import { COLORS } from "@/theme/colors"

export const shortWallet = (address: string) =>
  `${address.slice(0, 6)}…${address.slice(-4)}`

export function Wallet({
  address,
  compact = false,
}: {
  address: string
  compact?: boolean
}) {
  const { getAddressUrl } = useBlockExplorer()
  return (
    <Box display="flex" gap="8px" alignItems="center" minWidth={0}>
      <Typography
        component="code"
        variant="text3"
        title={address}
        sx={{
          fontFamily: "monospace",
          overflowWrap: "anywhere",
          userSelect: "all",
        }}
      >
        {compact ? shortWallet(address) : address}
      </Typography>
      <LinkGroup copyValue={address} linkValue={getAddressUrl(address)} />
    </Box>
  )
}

export function QueryError({
  message,
  retry,
}: {
  message: string
  retry: () => void
}) {
  return (
    <Typography
      role="alert"
      component="div"
      variant="text3"
      color={COLORS.dullRed}
    >
      {message} <Button onClick={retry}>Retry</Button>
    </Typography>
  )
}

type Entry = {
  address: string
  label?: string
  searchText?: string
}

type Column<Row> = {
  label: string
  renderCell: (row: Row) => ReactNode
  width?: string
  sort: (row: Row) => string | number | undefined
}

type Filter<Row> = {
  id: string
  label: string
  matches: (row: Row) => boolean
  disabled?: boolean
  empty?: string
}

type DirectoryProps<Row extends Entry> = {
  title: string
  description: string
  placeholder: string
  entity: string
  entityWidth?: string
  rows: Row[]
  filters: [Filter<Row>, ...Filter<Row>[]]
  moreFilters?: Filter<Row>[]
  columns: Column<Row>[]
  extraSorts?: Pick<Column<Row>, "label" | "sort">[]
  initialSort?: string
  initialDesc?: boolean
  loading?: boolean
  empty: string
  status?: ReactNode
  renderDetails: (row: Row) => ReactNode
  renderTools?: (rows: Row[], filter: string) => ReactNode
  action?: {
    label: string
    open: (row: Row) => void
    lookup: (wallet: Address) => void
    disabled?: boolean
  }
}

const compare = new Intl.Collator("en", { numeric: true, sensitivity: "base" })

export function Directory<Row extends Entry>({
  title,
  description,
  placeholder,
  entity,
  entityWidth = "24%",
  rows,
  filters,
  moreFilters = [],
  columns,
  extraSorts = [],
  initialSort = entity,
  initialDesc = false,
  loading,
  empty,
  status,
  renderDetails,
  renderTools,
  action,
}: DirectoryProps<Row>) {
  const { t } = useTranslation()
  const heading = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState("")
  // Start on the first filter. Searching covers every wallet without losing that selection.
  const [filter, setFilter] = useState(filters[0].id)
  const [searchFilter, setSearchFilter] = useState("all")
  const [sort, setSort] = useState(initialSort)
  const [desc, setDesc] = useState(initialDesc)
  const [size, setSize] = useState(15)
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState<string>()

  const term = query.trim()
  const address =
    action && isAddress(term) && term !== zeroAddress
      ? getAddress(term)
      : undefined
  const invalid = !!action && !address && /^0x\S{40,}$/i.test(term)
  const words = term.toLowerCase().replaceAll("...", "…").split(/\s+/)
  const found = !term
    ? rows
    : rows.filter((row) => {
        const text = [
          row.label,
          row.address,
          shortWallet(row.address),
          row.searchText,
        ]
          .join(" ")
          .toLowerCase()
        return words.every((word) => text.includes(word))
      })
  const scopeId = term ? searchFilter : filter
  const secondary = moreFilters.find((f) => f.id === scopeId)
  const active =
    secondary ?? filters.find((f) => f.id === scopeId) ?? filters[0]
  const heads = [
    {
      label: entity,
      sort: (row: Row) => row.label,
      width: entityWidth,
    },
    ...columns,
  ]
  const sortOptions = [...heads, ...extraSorts]
  const order = sortOptions.find((c) => c.label === sort)?.sort ?? heads[0].sort
  const matches = found.filter(active.matches).sort((a, b) => {
    const x = order(a)
    const y = order(b)
    if (x == null && y == null)
      return a.address.localeCompare(b.address) * (desc ? -1 : 1)
    if (x == null || y == null) return Number(x == null) - Number(y == null)
    const result =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : compare.compare(String(x), String(y))
    return result * (desc ? -1 : 1) || a.address.localeCompare(b.address)
  })
  const pages = Math.ceil(matches.length / size)
  const current = Math.min(page, Math.max(0, pages - 1))
  const start = current * size
  const go = (next = 0) => {
    setPage(next)
    setOpen(undefined)
    if (heading.current?.parentElement)
      heading.current.parentElement.scrollTop = 0
  }
  const changeSort = (key: string, reverse: boolean) => {
    setSort(key)
    setDesc(reverse)
    go()
  }
  const changeFilter = (id: string) => {
    if (term) setSearchFilter(id)
    else setFilter(id)
    go()
  }
  const search = (value: string) => {
    setQuery(value)
    setSearchFilter("all")
    go()
  }
  const direction = desc ? "descending" : "ascending"
  const direct =
    address &&
    action &&
    !found.some((r) => r.address.toLowerCase() === address.toLowerCase())

  return (
    <>
      <div className="toolbar" ref={heading}>
        <Typography variant="title2" component="h1">
          {title}
        </Typography>
        <TextField
          size="small"
          type="search"
          placeholder={placeholder}
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && address && action && !action.disabled)
              action.lookup(address)
          }}
          error={invalid}
          helperText={invalid && t("common.kyc.invalidAddress")}
          InputProps={{
            inputProps: {
              "aria-label": placeholder,
              spellCheck: false,
              autoCapitalize: "none",
            },
            startAdornment: (
              <Search width="18" height="18" {...directoryIconProps} />
            ),
          }}
          sx={{ width: "min(330px,100%)" }}
        />
        {!direct && renderTools?.(matches, active.id)}
        {direct && (
          <Button
            variant="contained"
            disabled={action.disabled}
            onClick={() => action.lookup(address)}
          >
            Open wallet
          </Button>
        )}
      </div>
      <div className="intro">
        <span>{description}</span>
        {status}
      </div>
      <div className="sheet">
        <div className="controls">
          <div className="filters" role="group" aria-label={`Filter ${title}`}>
            {filters.map((scope) => (
              <button
                type="button"
                key={scope.id}
                aria-pressed={active.id === scope.id}
                disabled={scope.disabled}
                onClick={() => changeFilter(scope.id)}
              >
                {scope.label}{" "}
                <span>
                  {scope.disabled ? "—" : found.filter(scope.matches).length}
                </span>
              </button>
            ))}
            {moreFilters.length > 0 && (
              <select
                aria-label="More filters"
                className={secondary ? "more active" : "more"}
                value={secondary?.id ?? ""}
                onChange={(e) =>
                  changeFilter(e.target.value || (term ? "all" : filters[0].id))
                }
              >
                <option value="">More filters</option>
                {moreFilters.map((scope) => (
                  <option
                    key={scope.id}
                    value={scope.id}
                    disabled={scope.disabled}
                  >
                    {scope.label} (
                    {scope.disabled ? "—" : found.filter(scope.matches).length})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="options">
            <select
              aria-label="Sort by"
              value={sort}
              onChange={(e) => changeSort(e.target.value, false)}
            >
              {sortOptions.map((col) => (
                <option key={col.label}>{col.label}</option>
              ))}
            </select>
            <button
              type="button"
              className="direction"
              aria-label={desc ? "Sort ascending" : "Sort descending"}
              onClick={() => changeSort(sort, !desc)}
            >
              {desc ? "↓" : "↑"}
            </button>
            <select
              aria-label="Rows per page"
              value={size}
              onChange={(e) => {
                const next = Number(e.target.value)
                setSize(next)
                go(Math.floor(start / next))
              }}
            >
              {[15, 25, 50].map((n) => (
                <option key={n} value={n}>
                  {n} per page
                </option>
              ))}
            </select>
          </div>
        </div>
        {matches.length > 0 && (
          <>
            <table className="opsTable" aria-label={title}>
              <thead>
                <tr>
                  {heads.map((col) => (
                    <th
                      key={col.label}
                      scope="col"
                      style={{ width: col.width }}
                      aria-sort={sort === col.label ? direction : undefined}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          changeSort(col.label, sort === col.label && !desc)
                        }
                      >
                        {col.label}
                        {sort === col.label && (
                          <Chevron
                            {...directoryIconProps}
                            className={desc ? "" : "up"}
                          />
                        )}
                      </button>
                    </th>
                  ))}
                  <th scope="col" style={{ width: "14%" }}>
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {matches.slice(start, start + size).map((row) => {
                  const expanded = open === row.address
                  const toggle = () =>
                    setOpen(expanded ? undefined : row.address)
                  const short = shortWallet(row.address)
                  const label = [row.label, short].filter(Boolean).join(" ")
                  const actionLabel = action?.label ?? "Details"
                  const showAction = action && !expanded
                  return (
                    <Fragment key={row.address}>
                      <tr
                        className={expanded ? "record expanded" : "record"}
                        onClick={toggle}
                      >
                        <td>
                          <button
                            type="button"
                            className="person"
                            aria-label={`Details for ${label}`}
                            aria-expanded={expanded}
                          >
                            <Chevron
                              className={expanded ? "" : "right"}
                              {...directoryIconProps}
                            />
                            {row.label ? (
                              <span>
                                {row.label}
                                <code>{short}</code>
                              </span>
                            ) : (
                              <code>{short}</code>
                            )}
                          </button>
                        </td>
                        {columns.map((col) => (
                          <td key={col.label} data-label={col.label}>
                            {col.renderCell(row)}
                          </td>
                        ))}
                        <td>
                          <button
                            type="button"
                            className="rowAction"
                            disabled={!!showAction && action.disabled}
                            aria-label={`${
                              expanded ? "Close" : actionLabel
                            } ${label}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              if (showAction) action.open(row)
                              else toggle()
                            }}
                          >
                            {expanded ? "Close" : actionLabel}
                            <Chevron
                              className={expanded ? "up" : "right"}
                              {...directoryIconProps}
                            />
                          </button>
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="detail">
                          <td
                            colSpan={heads.length + 1}
                            aria-label={`Details for ${label}`}
                          >
                            <div className="recordBody">
                              <div className="recordTools">
                                <Wallet address={row.address} />
                                {action && (
                                  <Button
                                    variant="contained"
                                    disabled={action.disabled}
                                    onClick={() => action.open(row)}
                                  >
                                    {action.label}
                                  </Button>
                                )}
                              </div>
                              {renderDetails(row)}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
            <div className="pager">
              <span aria-live="polite">
                {start + 1}–{Math.min(start + size, matches.length)} of{" "}
                {matches.length}
              </span>
              {pages > 1 && (
                <div className="options">
                  <button
                    type="button"
                    aria-label="Previous page"
                    disabled={current === 0}
                    onClick={() => go(current - 1)}
                  >
                    <Chevron className="left" {...directoryIconProps} />
                  </button>
                  <select
                    aria-label="Page"
                    value={current}
                    onChange={(e) => go(Number(e.target.value))}
                  >
                    {Array.from({ length: pages }, (_, i) => (
                      <option value={i} key={i}>
                        {i + 1} / {pages}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Next page"
                    disabled={current === pages - 1}
                    onClick={() => go(current + 1)}
                  >
                    <Chevron className="right" {...directoryIconProps} />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
        {!matches.length && (
          <div className="empty" role="status">
            {loading && "Loading…"}
            {!loading &&
              direct &&
              "This address is outside the list. Open the wallet to read it directly."}
            {!loading &&
              !direct &&
              (term
                ? "No matches in this view."
                : active.empty ??
                  (active.id === "all" ? empty : "No matches in this view."))}
            {!!query && (
              <Button onClick={() => search("")}>Clear search</Button>
            )}
          </div>
        )}
      </div>
    </>
  )
}

import { useMemo, useRef, useState } from "react"

import { Box, Button, Skeleton, TextField, Typography } from "@mui/material"

import { useBorrowerNames } from "@/app/[locale]/borrower/hooks/useBorrowerNames"
import Chevron from "@/assets/icons/downArrow_icon.svg"
import Plus from "@/assets/icons/plus_icon.svg"
import Search from "@/assets/icons/search_icon.svg"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { COLORS } from "@/theme/colors"

import { BorrowerDecision } from "./BorrowerDecision"
import { Action, BorrowerDetails, Status } from "./BorrowerDetails"
import { BorrowerEditor } from "./BorrowerEditor"
import {
  Borrower,
  Scope,
  Sort,
  buildDirectory,
  dateLabel,
  displayName,
  matchingBorrowers,
  shortWallet,
  sortedBorrowers,
  sorts,
  stages,
} from "../directory"
import { useAllBorrowerInvitations } from "../hooks/useAllBorrowerInvitations"
import { useAllBorrowerProfiles } from "../hooks/useAllBorrowerProfiles"
import { directoryIconProps, directoryStyle } from "../style"

type Selection = { action: Action; borrower: Borrower } | "invite"

const scopes = Object.keys(stages) as Scope[]

function SortHeading({
  column,
  label,
  sort,
  onSort,
}: {
  column: "name" | "invited" | "signed"
  label: string
  sort: Sort
  onSort: (key: Sort) => void
}) {
  const active = sort.startsWith(column)
  const asc = sort === `${column}Asc`
  const direction = asc ? "ascending" : "descending"
  return (
    <th scope="col" aria-sort={active ? direction : undefined}>
      <button
        type="button"
        onClick={() => onSort(asc ? `${column}Desc` : `${column}Asc`)}
      >
        {label}
        {active && (
          <Chevron className={asc ? "up" : ""} {...directoryIconProps} />
        )}
      </button>
    </th>
  )
}

function DirectoryRow({
  borrower,
  open,
  toggle,
  onAction,
}: {
  borrower: Borrower
  open: boolean
  toggle: () => void
  onAction: (action: Action) => void
}) {
  const { isTestnet } = useSelectedNetwork()
  const { address, stage, timeInvited, timeSigned } = borrower
  const name = displayName(borrower)
  const wallet = shortWallet(address)
  const register = stage === "ready" && isTestnet
  const edit = stage === "registered"
  const actionLabels = {
    awaiting: "Review",
    ready: isTestnet ? "Register" : "Review",
    registered: "Edit profile",
  }
  const action = open ? "Close" : actionLabels[stage]
  const handleAction = () => {
    if (open || !(edit || register)) toggle()
    else onAction(edit ? "edit" : "register")
  }
  return (
    <>
      <tr className={open ? "entry expanded" : "entry"} onClick={toggle}>
        <td>
          <button
            type="button"
            className="identity"
            aria-expanded={open}
            aria-label={`Details for ${name} ${wallet}`}
          >
            <Chevron className={open ? "" : "right"} {...directoryIconProps} />
            <span>
              {name}
              <code>{wallet}</code>
            </span>
          </button>
        </td>
        <td>
          <code>{wallet}</code>
        </td>
        <td aria-label={stages[stage]}>
          <Status stage={stage} />
        </td>
        <td>{dateLabel(timeInvited)}</td>
        <td>
          <span className="mobileDate">
            {timeSigned ? "Signed " : `Invited ${dateLabel(timeInvited)}`}
          </span>
          {timeSigned ? dateLabel(timeSigned) : <span className="dash">—</span>}
        </td>
        <td>
          <button
            type="button"
            className="rowAction"
            aria-label={`${action} ${name} ${wallet}`}
            onClick={(event) => {
              event.stopPropagation()
              handleAction()
            }}
          >
            {action}
            <Chevron
              className={open ? "up" : "right"}
              {...directoryIconProps}
            />
          </button>
        </td>
      </tr>
      {open && (
        <tr className="detail">
          <td colSpan={6} aria-label={`Borrower details for ${name}`}>
            <BorrowerDetails borrower={borrower} onAction={onAction} />
          </td>
        </tr>
      )}
    </>
  )
}

export function BorrowerDirectory() {
  const { chainId } = useSelectedNetwork()
  const panel = useRef<HTMLDivElement>(null)
  const invitations = useAllBorrowerInvitations()
  const profiles = useAllBorrowerProfiles()
  const names = useBorrowerNames()
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Scope>("all")
  const [searchFilter, setSearchFilter] = useState<Scope>("all")
  const [sort, setSort] = useState<Sort>("recent")
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(15)
  const [expanded, setExpanded] = useState<string>()
  const [selection, setSelection] = useState<Selection>()
  const [notice, setNotice] = useState("")

  const rows = useMemo(
    () =>
      buildDirectory(
        chainId,
        Array.isArray(invitations.data) ? invitations.data : [],
        Array.isArray(profiles.data) ? profiles.data : [],
        names.data,
      ),
    [chainId, invitations.data, profiles.data, names.data],
  )
  const searching = !!query.trim()
  const scope = searching ? searchFilter : filter
  const matches = useMemo(() => matchingBorrowers(rows, query), [rows, query])
  const sorted = useMemo(
    () => sortedBorrowers(matches, scope, sort),
    [matches, scope, sort],
  )
  const pages = Math.ceil(sorted.length / size)
  const current = Math.min(page, Math.max(0, pages - 1))
  const start = current * size

  const go = (next = 0) => {
    setPage(next)
    setExpanded(undefined)
    if (panel.current) panel.current.scrollTop = 0
  }
  const search = (value: string) => {
    setQuery(value)
    setSearchFilter("all")
    go()
  }
  const changeSort = (value: Sort) => {
    setSort(value)
    go()
  }
  const selectScope = (value: Scope) => {
    if (searching) setSearchFilter(value)
    else setFilter(value)
    go()
  }
  const close = () => setSelection(undefined)
  const success = (message: string) => {
    if (selection === "invite") {
      search("")
      setFilter("awaiting")
      setSort("recent")
    }
    setNotice(message)
    close()
  }
  const live =
    selection && selection !== "invite"
      ? rows.find((r) => r.address === selection.borrower.address)
      : undefined
  const loading = invitations.isLoading || profiles.isLoading
  const failed =
    invitations.isError ||
    profiles.isError ||
    (!loading &&
      (!Array.isArray(profiles.data) || !Array.isArray(invitations.data)))
  const heading = { sort, onSort: changeSort }

  return (
    <Box ref={panel} sx={directoryStyle} data-hj-suppress>
      <div className="toolbar">
        <Typography component="h1" variant="title2">
          Borrowers
        </Typography>
        <TextField
          size="small"
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Search name, alias or wallet"
          InputProps={{
            inputProps: { "aria-label": "Search name, alias or wallet" },
            startAdornment: (
              <Search width="18" height="18" {...directoryIconProps} />
            ),
          }}
          sx={{ width: "min(320px, 100%)" }}
        />
        <Button
          variant="contained"
          onClick={() => setSelection("invite")}
          startIcon={<Plus aria-hidden />}
        >
          Invite borrower
        </Button>
      </div>
      {notice && (
        <div role="status" className="notice">
          {notice}
          <Button onClick={() => setNotice("")}>Dismiss</Button>
        </div>
      )}
      {names.isError && (
        <Typography variant="text3" color={COLORS.amberText}>
          Some aliases are unavailable. Search by wallet address or legal name.
        </Typography>
      )}
      {failed && (
        <div className="empty" role="alert">
          Could not load the borrower directory.
          <Button
            onClick={() => {
              invitations.refetch()
              profiles.refetch()
            }}
          >
            Retry
          </Button>
        </div>
      )}
      {!failed && loading && (
        <div aria-label="Loading borrowers" role="status">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} height={48} />
          ))}
        </div>
      )}
      {!failed && !loading && (
        <div className="sheet">
          <div className="controls">
            <div role="group" aria-label="Borrower status" className="filters">
              {scopes.map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={scope === key}
                  onClick={() => selectScope(key)}
                >
                  {stages[key]}{" "}
                  <span>
                    {key === "all"
                      ? matches.length
                      : matches.filter((row) => row.stage === key).length}
                  </span>
                </button>
              ))}
            </div>
            <div className="options">
              <select
                aria-label="Sort borrowers"
                value={sort}
                onChange={(event) => changeSort(event.target.value as Sort)}
              >
                {Object.entries(sorts).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Rows per page"
                value={size}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  setSize(next)
                  go(Math.floor(start / next))
                }}
              >
                {[15, 25, 50].map((value) => (
                  <option key={value} value={value}>
                    {value} per page
                  </option>
                ))}
              </select>
            </div>
          </div>
          {sorted.length ? (
            <>
              <table aria-label="Borrower directory">
                <thead>
                  <tr>
                    <SortHeading column="name" label="Borrower" {...heading} />
                    <th scope="col">Wallet</th>
                    <th scope="col">Status</th>
                    <SortHeading
                      column="invited"
                      label="Invited"
                      {...heading}
                    />
                    <SortHeading
                      column="signed"
                      label="Last signed"
                      {...heading}
                    />
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.slice(start, start + size).map((borrower) => (
                    <DirectoryRow
                      key={borrower.address}
                      borrower={borrower}
                      open={expanded === borrower.address}
                      toggle={() =>
                        setExpanded(
                          expanded === borrower.address
                            ? undefined
                            : borrower.address,
                        )
                      }
                      onAction={(action) => setSelection({ action, borrower })}
                    />
                  ))}
                </tbody>
              </table>
              <div className="pager">
                <span aria-live="polite">
                  {start + 1}–{Math.min(start + size, sorted.length)} of{" "}
                  {sorted.length}
                </span>
                {pages > 1 && (
                  <div className="options">
                    <button
                      type="button"
                      aria-label="Previous page"
                      disabled={!current}
                      onClick={() => go(current - 1)}
                    >
                      <Chevron className="left" {...directoryIconProps} />
                    </button>
                    <select
                      aria-label="Page"
                      value={current}
                      onChange={(event) => go(Number(event.target.value))}
                    >
                      {Array.from({ length: pages }, (_, index) => (
                        <option key={index} value={index}>
                          {index + 1} / {pages}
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
          ) : (
            <div className="empty" role="status">
              {searching
                ? "No borrowers match your search."
                : "No borrowers in this view."}
              {searching && (
                <Button onClick={() => search("")}>Clear search</Button>
              )}
            </div>
          )}
        </div>
      )}
      {selection && (selection === "invite" || selection.action === "edit") && (
        <BorrowerEditor
          borrower={selection === "invite" ? undefined : selection.borrower}
          onClose={close}
          onSuccess={success}
        />
      )}
      {selection && selection !== "invite" && selection.action !== "edit" && (
        <BorrowerDecision
          action={selection.action}
          borrower={selection.borrower}
          live={live}
          onClose={close}
          onSuccess={success}
        />
      )}
    </Box>
  )
}

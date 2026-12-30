import { useState } from "react"

import { Box, TextField, Typography } from "@mui/material"

import { useSubmitUpdates } from "@/app/[locale]/borrower/policy/hooks/useSubmitUpdates"
import { useAppSelector } from "@/store/hooks"

import { EditLendersTable } from "./components/EditLendersTable"
import { AddModal } from "./components/Modals/AddModal"
import { ConfirmModal } from "./components/Modals/ConfirmModal"
import { FinalModal } from "./components/Modals/FinalModal"
import { EditLenderFlowStatuses, LendersTabProps } from "./interface"
import { readLenderNames } from "./lenderNames"

export const LendersTab = ({
  policyName,
  policy,
  controller,
  canEdit,
  selfOnboard,
}: LendersTabProps) => {
  const [search, setSearch] = useState("")
  const [confirm, setConfirm] = useState(false)
  const rows = useAppSelector((state) => state.policyLenders.lenders)
  const { submitUpdates, isSubmitting, isSuccess, isError, errorMessage } =
    useSubmitUpdates(policy ?? controller)
  const term = search.trim().toLowerCase()
  const names = readLenderNames()
  const filtered = rows.filter((lender) => {
    const address = lender.address.toLowerCase()
    return (
      lender.isAuthorized &&
      (address.includes(term) || names[address]?.toLowerCase().includes(term))
    )
  })
  const additions = rows.filter(
    (lender) => lender.status === EditLenderFlowStatuses.NEW,
  )
  const removals = rows.filter(
    (lender) => lender.status === EditLenderFlowStatuses.DELETED,
  )
  const count = additions.length + removals.length
  const submit = () => {
    if (!canEdit || isSubmitting || !count) return
    setConfirm(false)
    submitUpdates({
      addLenders: additions.map((lender) => lender.address),
      removeLenders: removals.map((lender) => lender.address),
    })
  }
  return (
    <>
      <div className="sectionTools">
        <TextField
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          type="search"
          size="small"
          placeholder="Search by name or address"
          sx={{ width: "260px" }}
          inputProps={{ "aria-label": "Search lenders" }}
        />
        {canEdit && (
          <Box display="flex" alignItems="center" gap="10px" flexWrap="wrap">
            {!!count && (
              <Typography variant="text3">
                {count} pending {count === 1 ? "change" : "changes"}
              </Typography>
            )}
            <AddModal disabled={isSubmitting} />
            <ConfirmModal
              open={confirm}
              setIsOpen={setConfirm}
              policyName={policyName}
              names={names}
              changes={[...additions, ...removals]}
              blocksDeposits={!!policy}
              disableConfirm={!count || isSubmitting}
              handleClickSubmit={submit}
            />
          </Box>
        )}
      </div>
      {selfOnboard && (
        <div className="statusLine">
          These are recorded credentials. Other wallets may qualify when they
          use a market. Manual edits are disabled here while a pull provider is
          attached.
        </div>
      )}
      {!selfOnboard && !canEdit && (
        <div className="statusLine">
          Manual edits require an active borrower grant and the borrower wallet.
        </div>
      )}
      <EditLendersTable
        names={names}
        key={term}
        filteredLenders={filtered}
        isFiltered={!!term}
        canEditLenders={canEdit && !isSubmitting}
      />
      <FinalModal
        isLoading={isSubmitting}
        isSuccess={isSuccess}
        isError={isError}
        errorMessage={errorMessage}
        handleTryAgain={submit}
      />
    </>
  )
}

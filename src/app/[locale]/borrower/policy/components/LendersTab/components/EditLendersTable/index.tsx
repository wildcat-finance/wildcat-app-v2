import { useState } from "react"

import { Box, Button, IconButton, SvgIcon, Typography } from "@mui/material"
import { DataGrid } from "@mui/x-data-grid"
import { useTranslation } from "react-i18next"
import { useMeasure } from "react-use"

import { LenderName } from "@/app/[locale]/borrower/market/[address]/components/MarketAuthorisedLenders/components/LenderName"
import Cross from "@/assets/icons/cross_icon.svg"
import { PolicyAddress } from "@/components/RoleProviders/PolicyAddress"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import { setPolicyLenders } from "@/store/slices/policyLendersSlice/policyLendersSlice"
import { COLORS } from "@/theme/colors"

import { TypeSafeColDef, EditLendersTableModel } from "./interface"
import {
  AddedDot,
  EditLendersTableStyles,
  NoLendersBox,
  UndoButton,
} from "./style"
import { EditLenderFlowStatuses, LendersItem } from "../../interface"
import { DeleteModal } from "../Modals/DeleteModal"

export const EditLendersTable = ({
  names,
  filteredLenders,
  isFiltered,
  canEditLenders,
}: {
  names: Record<string, string>
  filteredLenders: LendersItem[]
  isFiltered: boolean
  canEditLenders: boolean
}) => {
  const dispatch = useAppDispatch()
  const { t } = useTranslation()
  const lenders = useAppSelector((state) => state.policyLenders.lenders)
  const [measure, { width }] = useMeasure<HTMLDivElement>()
  const compact = width > 0 && width < 655

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false)
  const [lenderToDelete, setLenderToDelete] = useState<string>("")

  const noLenders = filteredLenders.length === 0

  const setStatus = (address: string, status: EditLenderFlowStatuses) => {
    dispatch(
      setPolicyLenders(
        lenders.map((row) =>
          row.address === address ? { ...row, status } : row,
        ),
      ),
    )
  }

  const renderName = ({ address, status }: LendersItem) => {
    if (status === EditLenderFlowStatuses.DELETED)
      return (
        <Typography
          color={COLORS.santasGrey}
          variant="text3"
          sx={{ textDecoration: "line-through" }}
        >
          {names[address.toLowerCase()] ||
            t("editLendersList.forms.edit.table.addName")}
        </Typography>
      )
    return (
      <>
        {status === EditLenderFlowStatuses.NEW && <Box sx={AddedDot} />}
        <LenderName address={address} />
      </>
    )
  }

  const renderAddress = ({ address, status }: LendersItem) => (
    <Box
      sx={{
        minWidth: 0,
        width: "100%",
        textDecoration:
          status === EditLenderFlowStatuses.DELETED ? "line-through" : "none",
      }}
    >
      <PolicyAddress address={address} label="lender" />
    </Box>
  )

  const renderAction = ({ address, status }: LendersItem) => {
    if (!canEditLenders) return null
    if (status === EditLenderFlowStatuses.DELETED)
      return (
        <Button
          sx={UndoButton}
          onClick={() => setStatus(address, EditLenderFlowStatuses.OLD)}
        >
          {t("editLendersList.forms.edit.table.undo")}
        </Button>
      )
    return (
      <IconButton
        aria-label={`Remove ${address}`}
        onClick={() => {
          if (status === EditLenderFlowStatuses.NEW) {
            setLenderToDelete(address)
            setIsDeleteModalOpen(true)
          } else {
            setStatus(address, EditLenderFlowStatuses.DELETED)
          }
        }}
      >
        <SvgIcon
          fontSize="small"
          sx={{ "& path": { fill: COLORS.blackRock07 } }}
        >
          <Cross />
        </SvgIcon>
      </IconButton>
    )
  }

  const columns: TypeSafeColDef<EditLendersTableModel>[] = [
    {
      field: "name",
      headerName: "Name",
      minWidth: 170,
      flex: 1,
      renderCell: ({ row }) => renderName(row),
    },
    {
      field: "address",
      headerName: "Wallet address",
      minWidth: 380,
      flex: 1.5,
      renderCell: ({ row }) => renderAddress(row),
    },
  ]
  if (canEditLenders)
    columns.push({
      field: "delete",
      headerName: "",
      width: 75,
      align: "right",
      renderCell: ({ row }) => renderAction(row),
    })
  const compactColumn: TypeSafeColDef<EditLendersTableModel> = {
    field: "address",
    headerName: "Lender",
    flex: 1,
    renderCell: ({ row }) => (
      <Box width="100%" sx={{ whiteSpace: "normal" }}>
        <Box display="flex" alignItems="center" gap="6px" mb="4px">
          <Box display="flex" alignItems="center" flex={1} minWidth={0}>
            {renderName(row)}
          </Box>
          {renderAction(row)}
        </Box>
        {renderAddress(row)}
      </Box>
    ),
  }

  return (
    <div ref={measure}>
      {!noLenders && (
        <DataGrid
          columns={compact ? [compactColumn] : columns}
          rows={filteredLenders}
          aria-label="Policy lenders"
          className="policyGrid"
          disableRowSelectionOnClick
          hideFooter={filteredLenders.length <= 15}
          pageSizeOptions={[15, 30, 60]}
          initialState={{ pagination: { paginationModel: { pageSize: 15 } } }}
          columnHeaderHeight={40}
          sx={EditLendersTableStyles}
          getRowHeight={() => "auto"}
          disableColumnSorting
        />
      )}

      {noLenders && (
        <Box className="empty" sx={NoLendersBox}>
          <Typography variant="text3" color={COLORS.santasGrey}>
            {isFiltered
              ? `${t("editLendersList.forms.edit.table.noLenders")}`
              : "No lenders recorded for this policy"}
          </Typography>
        </Box>
      )}

      <DeleteModal
        isOpen={isDeleteModalOpen}
        setIsOpen={setIsDeleteModalOpen}
        lenderAddress={lenderToDelete}
      />
    </div>
  )
}

import { useState } from "react"

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@mui/material"

import { dialogStyle } from "@/app/[locale]/admin/style"
import { InputLabel } from "@/components/InputLabel"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import { setPolicyLenders } from "@/store/slices/policyLendersSlice/policyLendersSlice"

import { useAddLenderForm } from "./useAddLenderForm"
import { EditLenderFlowStatuses } from "../../../interface"
import { readLenderNames } from "../../../lenderNames"

export const AddModal = ({ disabled }: { disabled: boolean }) => {
  const dispatch = useAppDispatch()
  const lenders = useAppSelector((state) => state.policyLenders.lenders)
  const [open, setOpen] = useState(false)
  const existing = lenders
    .filter((lender) => lender.isAuthorized)
    .map((lender) => lender.address)
  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
    reset,
  } = useAddLenderForm(existing)

  const close = () => setOpen(false)
  const add = handleSubmit(({ address, name }) => {
    if (disabled) return
    const wallet = address.toLowerCase()
    if (name.trim()) {
      const names = readLenderNames()
      names[wallet] = name.trim()
      try {
        localStorage.setItem("lenders-name", JSON.stringify(names))
      } catch {
        // The draft is independent of the optional local label.
      }
    }
    dispatch(
      setPolicyLenders([
        ...lenders.filter((row) => row.address.toLowerCase() !== wallet),
        {
          id: wallet,
          address: wallet,
          status: EditLenderFlowStatuses.NEW,
          isAuthorized: true,
        },
      ]),
    )
    close()
  })

  return (
    <>
      <Button
        disabled={disabled}
        onClick={() => {
          reset()
          setOpen(true)
        }}
        variant="outlined"
        size="small"
      >
        Add lender
      </Button>
      <Dialog
        open={open}
        onClose={close}
        sx={dialogStyle}
        maxWidth="sm"
        aria-labelledby="add-lender"
      >
        <DialogTitle id="add-lender">Add lender</DialogTitle>
        <DialogContent>
          <Stack
            spacing={2}
            sx={{ pt: "6px", "& .MuiFormControl-root": { height: "auto" } }}
          >
            <InputLabel label="Wallet address">
              <TextField
                inputProps={{ "aria-label": "Wallet address" }}
                placeholder="0x…"
                autoFocus
                fullWidth
                {...register("address")}
                error={!!errors.address}
                helperText={errors.address?.message}
              />
            </InputLabel>
            <InputLabel label="Local name (optional)">
              <TextField
                fullWidth
                inputProps={{ "aria-label": "Local name (optional)" }}
                {...register("name")}
              />
            </InputLabel>
            <Typography variant="text3">
              You can review the change before submitting it onchain.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!isValid || disabled}
            onClick={add}
          >
            Add to list
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}

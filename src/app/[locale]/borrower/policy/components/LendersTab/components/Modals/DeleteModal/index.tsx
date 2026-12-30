import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "@mui/material"

import { dialogStyle } from "@/app/[locale]/admin/style"
import { PolicyAddress } from "@/components/RoleProviders/PolicyAddress"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import { setPolicyLenders } from "@/store/slices/policyLendersSlice/policyLendersSlice"

export type DeleteModalProps = {
  isOpen: boolean
  setIsOpen: (open: boolean) => void
  lenderAddress: string
}

export const DeleteModal = ({
  isOpen,
  setIsOpen,
  lenderAddress,
}: DeleteModalProps) => {
  const dispatch = useAppDispatch()
  const lendersList = useAppSelector((state) => state.policyLenders.lenders)
  const close = () => setIsOpen(false)
  const discard = () => {
    dispatch(
      setPolicyLenders(
        lendersList.filter((lender) => lender.address !== lenderAddress),
      ),
    )
    close()
  }

  return (
    <Dialog
      open={isOpen}
      onClose={close}
      maxWidth="sm"
      sx={dialogStyle}
      aria-labelledby="discard-addition"
    >
      <DialogTitle id="discard-addition">Discard pending addition?</DialogTitle>
      <DialogContent>
        {lenderAddress && (
          <PolicyAddress address={lenderAddress} label="lender" />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Cancel</Button>
        <Button variant="contained" onClick={discard}>
          Discard
        </Button>
      </DialogActions>
    </Dialog>
  )
}

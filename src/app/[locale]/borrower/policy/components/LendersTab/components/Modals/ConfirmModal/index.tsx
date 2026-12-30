import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material"
import { useTranslation } from "react-i18next"

import { dialogStyle } from "@/app/[locale]/admin/style"
import { PolicyAddress } from "@/components/RoleProviders/PolicyAddress"
import { COLORS } from "@/theme/colors"

import { EditLenderFlowStatuses, type LendersItem } from "../../../interface"

type ConfirmModalProps = {
  open: boolean
  setIsOpen: (open: boolean) => void
  disableConfirm: boolean
  policyName?: string
  handleClickSubmit: () => void
  changes: LendersItem[]
  names: Record<string, string>
  blocksDeposits: boolean
}

export const ConfirmModal = ({
  open,
  setIsOpen,
  disableConfirm,
  policyName,
  handleClickSubmit,
  changes,
  names,
  blocksDeposits,
}: ConfirmModalProps) => {
  const { t } = useTranslation()
  const close = () => setIsOpen(false)
  return (
    <>
      <Button
        disabled={disableConfirm}
        onClick={() => setIsOpen(true)}
        variant="contained"
        size="small"
      >
        Review changes
      </Button>
      <Dialog
        open={open}
        onClose={close}
        sx={dialogStyle}
        maxWidth="sm"
        aria-labelledby="review-lenders"
      >
        <DialogTitle id="review-lenders">Review lender changes</DialogTitle>
        <DialogContent>
          <Typography variant="text3" component="p" sx={{ mb: "14px" }}>
            Changes apply to every market using <strong>{policyName}</strong>.{" "}
            {t("editLendersList.forms.confirm.keepInMind")}
          </Typography>
          {changes.map(({ address, status }) => {
            const removal = status === EditLenderFlowStatuses.DELETED
            const action = blocksDeposits ? "Block deposits" : "Remove access"
            const name = names[address.toLowerCase()]
            return (
              <Box
                key={address}
                sx={{ borderTop: `1px solid ${COLORS.whiteLilac}`, py: "10px" }}
              >
                <Typography
                  variant="text3Highlighted"
                  color={removal ? COLORS.dullRed : COLORS.blackRock}
                >
                  {removal ? action : "Grant access"}
                </Typography>
                {name && <Typography variant="text3"> · {name}</Typography>}
                <PolicyAddress address={address} label="lender" />
              </Box>
            )
          })}
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Back</Button>
          <Button
            variant="contained"
            disabled={disableConfirm}
            onClick={handleClickSubmit}
          >
            Confirm
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}

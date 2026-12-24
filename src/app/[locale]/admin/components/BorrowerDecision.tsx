import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material"

import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { COLORS } from "@/theme/colors"

import { Wallet } from "./BorrowerDetails"
import { Borrower, dateLabel, displayName } from "../directory"
import { useCancelInvite } from "../hooks/useCancelInvite"
import { useRegisterTestnetBorrower } from "../hooks/useRegisterTestnetBorrower"
import { dialogStyle } from "../style"

export function BorrowerDecision({
  borrower,
  live,
  action,
  onClose,
  onSuccess,
}: {
  borrower: Borrower
  live?: Borrower
  action: "cancel" | "register"
  onClose: () => void
  onSuccess: (notice: string) => void
}) {
  const { name, isTestnet } = useSelectedNetwork()
  const cancel = useCancelInvite()
  const register = useRegisterTestnetBorrower()
  const deleting = action === "cancel"
  const mutation = deleting ? cancel : register
  const { address, timeSigned, registeredOnChain } = borrower
  const manual = !deleting && !isTestnet
  const changed =
    !live ||
    live.stage !== borrower.stage ||
    live.registeredOnChain !== registeredOnChain ||
    live.timeSigned?.getTime() !== timeSigned?.getTime()
  const cancelTitle = timeSigned
    ? "Delete signed invitation?"
    : "Cancel invitation?"
  const registerTitle = manual ? "Mainnet registration" : `Register on ${name}?`
  const cancelLabel = timeSigned ? "Delete signed records" : "Delete invitation"
  const confirmLabel = deleting ? cancelLabel : `Register on ${name}`
  const backLabel = manual ? "Done" : "Back"

  const confirm = () => {
    if (mutation.isPending || changed) return
    if (deleting && borrower.stage !== "registered") {
      cancel.mutate(address, {
        onSuccess: () =>
          onSuccess(`Invitation cancelled for ${displayName(borrower)}.`),
      })
    } else if (!deleting && isTestnet && timeSigned && !registeredOnChain) {
      register.mutate(address, {
        onSuccess: () =>
          onSuccess(`${displayName(borrower)} registered on ${name}.`),
      })
    }
  }

  return (
    <Dialog
      open
      onClose={mutation.isPending ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      sx={dialogStyle}
      aria-labelledby="decision-heading"
      data-hj-suppress
    >
      <DialogTitle id="decision-heading">
        {deleting ? cancelTitle : registerTitle}
      </DialogTitle>
      <DialogContent>
        <Box display="grid" gap="14px" sx={{ overflowWrap: "anywhere" }}>
          <Typography variant="text2Highlighted">
            {displayName(borrower)} · {name}
          </Typography>
          <Wallet address={address} />
          {deleting && (
            <>
              <Box bgcolor={COLORS.remy} p="14px" borderRadius="10px">
                <Typography variant="text2Highlighted" component="p">
                  {timeSigned
                    ? `This borrower signed on ${dateLabel(timeSigned)}.`
                    : "No signature is on file."}
                </Typography>
                <Typography variant="text2" component="p" mt="4px">
                  Cancelling permanently deletes the invitation and borrower
                  profile from Wildcat’s database. It also deletes this wallet’s
                  signatures and refusals for all versions of the borrower terms
                  on {name}.
                </Typography>
              </Box>
              <Typography variant="text2">
                {registeredOnChain
                  ? "This wallet will stay registered onchain."
                  : "This does not change onchain permissions."}
              </Typography>
            </>
          )}
          {manual && (
            <Typography variant="text2">
              The Foundation completes registration outside the app. Use the
              wallet address above on {name}. The borrower moves to Registered
              when Wildcat detects the transaction.
            </Typography>
          )}
          {!deleting && isTestnet && (
            <Box>
              <Typography variant="text2" component="p">
                Last signed on {dateLabel(timeSigned, true)}.
              </Typography>
              <Typography
                variant="text3"
                component="p"
                color={COLORS.blackRock07}
                mt="4px"
              >
                Confirm in your wallet to grant borrower permissions on {name}.
              </Typography>
            </Box>
          )}
          {changed && !mutation.isPending && (
            <Typography role="alert" variant="text2" color={COLORS.dullRed}>
              The borrower status changed. Reopen their details to review the
              latest information.
            </Typography>
          )}
          {mutation.isError && (
            <Typography role="alert" variant="text2" color={COLORS.dullRed}>
              {deleting
                ? "Could not cancel the invitation. Please try again."
                : "Registration failed. Check your wallet and selected network."}
            </Typography>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button disabled={mutation.isPending} onClick={onClose}>
          {deleting ? "Keep invitation" : backLabel}
        </Button>
        {!manual && (
          <Button
            variant="contained"
            disabled={mutation.isPending || changed}
            onClick={confirm}
            sx={
              deleting
                ? {
                    bgcolor: COLORS.dullRed,
                    "&:hover": { bgcolor: COLORS.dullRed08 },
                  }
                : undefined
            }
          >
            {mutation.isPending ? "Processing…" : confirmLabel}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}

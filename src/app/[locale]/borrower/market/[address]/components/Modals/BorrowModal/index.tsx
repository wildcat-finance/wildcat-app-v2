import { ChangeEvent, useEffect, useState } from "react"
import * as React from "react"

import { Box, Button, Dialog, Tooltip, Typography } from "@mui/material"
import humanizeDuration from "humanize-duration"
import { useTranslation } from "react-i18next"

import { ErrorModal } from "@/app/[locale]/borrower/market/[address]/components/Modals/FinalModals/ErrorModal"
import { LoadingModal } from "@/app/[locale]/borrower/market/[address]/components/Modals/FinalModals/LoadingModal"
import { SuccessModal } from "@/app/[locale]/borrower/market/[address]/components/Modals/FinalModals/SuccessModal"
import {
  ModalSteps,
  useApprovalModal,
} from "@/app/[locale]/borrower/market/[address]/components/Modals/hooks/useApprovalModal"
import {
  TxModalDialog,
  TxModalInfoItem,
  TxModalInfoTitle,
} from "@/app/[locale]/borrower/market/[address]/components/Modals/style"
import { useBorrow } from "@/app/[locale]/borrower/market/[address]/hooks/useBorrow"
import { NumberTextField } from "@/components/NumberTextfield"
import { TextfieldChip } from "@/components/TextfieldAdornments/TextfieldChip"
import { toastError } from "@/components/Toasts"
import { TxModalFooter } from "@/components/TxModalComponents/TxModalFooter"
import { TxModalHeader } from "@/components/TxModalComponents/TxModalHeader"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { COLORS } from "@/theme/colors"
import { formatBps, formatTokenWithCommas } from "@/utils/formatters"
import {
  isRevolvingAprMarket,
  projectRevolvingLenderAprBips,
} from "@/utils/marketApr"

import { BorrowModalProps } from "./interface"

export const BorrowModal = ({
  marketAccount,
  disableBorrowBtn,
}: BorrowModalProps) => {
  const { t } = useTranslation()
  const [amount, setAmount] = useState("")
  const [showSuccessPopup, setShowSuccessPopup] = useState(false)
  const [showErrorPopup, setShowErrorPopup] = useState(false)
  const [txHash, setTxHash] = useState<string | undefined>()

  const modal = useApprovalModal(
    setShowSuccessPopup,
    setShowErrorPopup,
    setAmount,
    setTxHash,
  )

  const { market } = marketAccount
  const {
    touGateState,
    isWrongNetwork,
    isSelectionMismatch,
    isAgreementFetching,
    refetchAgreementStatus,
  } = useNetworkGate({
    desiredChainId: market.chainId,
    agreementParty: "Borrower",
  })
  const touActionBlocked = touGateState !== "unblocked"
  const touRetryAvailable = touGateState === "unknown" && !isAgreementFetching
  const networkActionBlocked = isWrongNetwork || isSelectionMismatch

  const { mutate, isSuccess, isError, isPending } = useBorrow(
    marketAccount,
    setTxHash,
  )

  const handleAmountChange = (evt: ChangeEvent<HTMLInputElement>) => {
    const { value } = evt.target
    setAmount(value)
  }

  const handleBorrow = () => {
    if (disableBorrowBtn || touActionBlocked || networkActionBlocked) return

    modal.setFlowStep(ModalSteps.approved)
  }

  const handleConfirm = () => {
    if (disableBorrowBtn || touActionBlocked || networkActionBlocked) return

    mutate(amount)
  }

  const handleOpenBorrowModal = () => {
    if (touRetryAvailable) {
      toastError(t("agreement.gate.retryToast"))
      refetchAgreementStatus().catch(() => undefined)
      return
    }
    if (touActionBlocked || networkActionBlocked) return
    modal.handleOpenModal()
  }

  const handleTryAgain = () => {
    handleConfirm()
    setShowErrorPopup(false)
  }

  const underlyingBorrowAmount = amount
    ? marketAccount.market.underlyingToken.parseAmount(amount)
    : marketAccount.market.underlyingToken.parseAmount(0)

  const isRevolving = isRevolvingAprMarket(market)
  const projectedBorrowApr = isRevolving
    ? projectRevolvingLenderAprBips(market, {
        borrowAmount: underlyingBorrowAmount,
      })
    : undefined

  const leftBorrowAmount = market.borrowableAssets.sub(underlyingBorrowAmount)

  const displayableSeconds =
    market.secondsBeforeDelinquency > 0 &&
    market.secondsBeforeDelinquency < Number.MAX_SAFE_INTEGER

  const remainingInterest =
    market.totalDebts.gt(0) && !market.isClosed && displayableSeconds
      ? humanizeDuration(market.secondsBeforeDelinquency * 1_000, {
          largest: 1,
        })
      : ""

  const secondsBeforeDelinquencyAfterTx =
    market.getSecondsBeforeDelinquencyForBorrowedAmount(underlyingBorrowAmount)
  const displayableSecondsAfterTx =
    secondsBeforeDelinquencyAfterTx > 0 &&
    secondsBeforeDelinquencyAfterTx < Number.MAX_SAFE_INTEGER
  const millisecondsBeforeDelinquency = secondsBeforeDelinquencyAfterTx * 1_000

  const remainingInterestAfterTx =
    market.totalDebts.gt(0) &&
    !market.isClosed &&
    underlyingBorrowAmount.lt(market.borrowableAssets) &&
    displayableSecondsAfterTx
      ? humanizeDuration(millisecondsBeforeDelinquency, {
          largest: 1,
        })
      : ""

  const showForm = !(isPending || showSuccessPopup || showErrorPopup)

  const disableBorrow =
    touActionBlocked ||
    networkActionBlocked ||
    disableBorrowBtn ||
    market.isClosed ||
    market.borrowableAssets.eq(0) ||
    underlyingBorrowAmount.gt(market.borrowableAssets) ||
    underlyingBorrowAmount.eq(0)

  useEffect(() => {
    if (isError) {
      setShowErrorPopup(true)
    }
    if (isSuccess) {
      setShowSuccessPopup(true)
    }
  }, [isError, isSuccess])

  useEffect(() => {
    if (modal.isModalOpen && (touActionBlocked || networkActionBlocked)) {
      modal.handleCloseModal()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [networkActionBlocked, touActionBlocked])

  let borrowTooltip = ""
  if (touGateState === "blocked") {
    borrowTooltip = t("marketDetails.borrower.touGate.blockedTooltip")
  } else if (touGateState === "unknown") {
    borrowTooltip = isAgreementFetching
      ? t("agreement.gate.checking")
      : t("agreement.gate.retryTooltipClick")
  } else if (networkActionBlocked) {
    borrowTooltip = t("marketDetails.borrower.touGate.networkTooltip")
  }

  return (
    <>
      <Tooltip title={borrowTooltip}>
        <span>
          <Button
            onClick={handleOpenBorrowModal}
            variant="contained"
            size="large"
            sx={{ width: "152px" }}
            disabled={
              disableBorrowBtn ||
              networkActionBlocked ||
              (touActionBlocked && !touRetryAvailable)
            }
          >
            {t("marketDetails.borrower.modals.borrow.borrow")}
          </Button>
        </span>
      </Tooltip>

      <Dialog
        open={modal.isModalOpen}
        onClose={isPending ? undefined : modal.handleCloseModal}
        sx={TxModalDialog}
      >
        {showForm && (
          <TxModalHeader
            title={t("marketDetails.borrower.modals.borrow.borrow")}
            arrowOnClick={
              modal.hideArrowButton || !showForm ? null : modal.handleClickBack
            }
            crossOnClick={modal.hideCrossButton ? null : modal.handleCloseModal}
          />
        )}

        {showForm && (
          <Box width="100%" height="100%" padding="0 24px">
            {modal.approvedStep && (
              <Box sx={TxModalInfoItem} marginBottom="8px">
                <Typography variant="text3" sx={TxModalInfoTitle}>
                  {t("marketDetails.borrower.modals.borrow.borrowSum")}
                </Typography>
                <Typography variant="text3">
                  {amount} {market.underlyingToken.symbol}
                </Typography>
              </Box>
            )}

            <Box sx={TxModalInfoItem} marginBottom="8px">
              <Typography variant="text3" sx={TxModalInfoTitle}>
                {t("common.fields.availableToBorrow")}
                {modal.approvedStep &&
                  t("marketDetails.borrower.modals.borrow.afterTransaction")}
              </Typography>
              <Typography variant="text3">
                {formatTokenWithCommas(
                  modal.approvedStep
                    ? leftBorrowAmount
                    : marketAccount.market.borrowableAssets,
                  {
                    withSymbol: true,
                  },
                )}
              </Typography>
            </Box>

            {(modal.approvedStep
              ? !!remainingInterestAfterTx
              : !!remainingInterest) && (
              <Box
                sx={TxModalInfoItem}
                marginBottom={
                  isRevolving &&
                  projectedBorrowApr &&
                  underlyingBorrowAmount.gt(0)
                    ? "8px"
                    : "20px"
                }
              >
                <Typography variant="text3" sx={TxModalInfoTitle}>
                  {t("marketDetails.borrower.modals.borrow.interestRemaining")}
                  {modal.approvedStep &&
                    t("marketDetails.borrower.modals.borrow.afterTransaction")}
                </Typography>
                <Typography variant="text3">
                  {modal.approvedStep
                    ? remainingInterestAfterTx
                    : remainingInterest}
                </Typography>
              </Box>
            )}

            {isRevolving &&
              projectedBorrowApr &&
              underlyingBorrowAmount.gt(0) && (
                <Box
                  sx={{
                    ...TxModalInfoItem,
                    alignItems: "baseline",
                    gap: "6px",
                  }}
                  marginBottom="20px"
                >
                  <Typography
                    variant="text3"
                    sx={{ ...TxModalInfoTitle, whiteSpace: "nowrap" }}
                  >
                    {t(
                      "marketDetails.borrower.modals.borrow.aprAfterBorrowing",
                      {
                        amount: formatTokenWithCommas(underlyingBorrowAmount),
                        symbol: market.underlyingToken.symbol,
                      },
                    )}
                  </Typography>
                  <Box
                    sx={{
                      flex: 1,
                      borderBottom: `1px dashed ${COLORS.whiteLilac}`,
                      minWidth: "16px",
                    }}
                  />
                  <Typography
                    variant="text3"
                    sx={{
                      color: COLORS.bunker,
                      whiteSpace: "nowrap",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {`${formatBps(
                      projectedBorrowApr.currentAprBips,
                    )}% → ${formatBps(projectedBorrowApr.projectedAprBips)}%`}
                  </Typography>
                </Box>
              )}

            {!modal.approvedStep && (
              <NumberTextField
                label={`Up to ${formatTokenWithCommas(
                  marketAccount.market.borrowableAssets,
                )}`}
                helperText={
                  underlyingBorrowAmount.gt(market.borrowableAssets)
                    ? `Please, input amount under ${formatTokenWithCommas(
                        market.borrowableAssets,
                        { withSymbol: true },
                      )}`
                    : ""
                }
                error={underlyingBorrowAmount.gt(market.borrowableAssets)}
                size="medium"
                style={{ width: "100%" }}
                value={amount}
                onChange={handleAmountChange}
                endAdornment={
                  <TextfieldChip
                    text={market.underlyingToken.symbol}
                    size="small"
                  />
                }
              />
            )}
          </Box>
        )}

        {isPending && <LoadingModal txHash={txHash} />}
        {showErrorPopup && (
          <ErrorModal
            onTryAgain={handleTryAgain}
            onClose={modal.handleCloseModal}
            txHash={txHash}
          />
        )}
        {showSuccessPopup && (
          <SuccessModal onClose={modal.handleCloseModal} txHash={txHash} />
        )}

        <TxModalFooter
          mainBtnText={
            modal.approvedStep
              ? t("common.buttons.confirm")
              : t("marketDetails.borrower.modals.borrow.borrow")
          }
          mainBtnOnClick={modal.approvedStep ? handleConfirm : handleBorrow}
          disableMainBtn={disableBorrow}
          hideButtons={!showForm}
        />
      </Dialog>
    </>
  )
}

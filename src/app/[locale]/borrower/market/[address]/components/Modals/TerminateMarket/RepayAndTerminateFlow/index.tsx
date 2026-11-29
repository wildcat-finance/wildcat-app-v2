import React, { useEffect, useState } from "react"

import { Box, Button, Dialog, Typography } from "@mui/material"
import {
  CloseMarketStatus,
  MAX_UNPAID_BATCHES_PER_SETTLEMENT_TX,
  minTokenAmount,
  TokenAmount,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"

import { ErrorModal } from "@/app/[locale]/borrower/market/[address]/components/Modals/FinalModals/ErrorModal"
import { LoadingModal } from "@/app/[locale]/borrower/market/[address]/components/Modals/FinalModals/LoadingModal"
import { SuccessModal } from "@/app/[locale]/borrower/market/[address]/components/Modals/FinalModals/SuccessModal"
import { useApprove } from "@/app/[locale]/borrower/market/[address]/hooks/useGetApproval"
import { useGetWithdrawals } from "@/app/[locale]/borrower/market/[address]/hooks/useGetWithdrawals"
import { useProcessUnpaidWithdrawalBatch } from "@/app/[locale]/borrower/market/[address]/hooks/useProcessUnpaidWithdrawalBatch"
import { LinkGroup } from "@/components/LinkComponent"
import { TxModalFooter } from "@/components/TxModalComponents/TxModalFooter"
import { TxModalHeader } from "@/components/TxModalComponents/TxModalHeader"
import { useBlockExplorer } from "@/hooks/useBlockExplorer"
import { COLORS } from "@/theme/colors"
import { isUSDTLikeToken } from "@/utils/constants"
import { formatTokenWithCommas } from "@/utils/formatters"

import { RepayAndTerminateFlowProps } from "./interface"
import {
  RepayedModalContainer,
  RepayedTypoContainer,
  TerminateAlertContainer,
  TerminateDetailsContainer,
  TerminateDialogContainer,
  TerminateTotalContainer,
} from "./style"
import { TerminateModalSteps, useTerminateModal } from "./useTerminateModal"

export const RepayAndTerminateFlow = ({
  marketAccount,
  terminateFunc,
  isTerminating,
  isOpen,
  onClose,
  successPopup,
  errorPopup,
  terminateTxHash,
}: RepayAndTerminateFlowProps) => {
  const { t } = useTranslation()
  const [approveTxHash, setApproveTxHash] = useState<string | undefined>("")
  const [repayTxHash, setRepayTxHash] = useState<string | undefined>("")
  const modal = useTerminateModal()
  const { getTxUrl } = useBlockExplorer()

  const isModalOpen = isOpen && !modal.closedModalStep

  const { market } = marketAccount
  const { data: withdrawals } = useGetWithdrawals(market)
  const resetFirst =
    marketAccount.underlyingApproval > BigInt(0) &&
    isUSDTLikeToken(market.underlyingToken.address)

  const {
    mutateAsync: approve,
    isPending: isApproving,
    isError: isApproveError,
  } = useApprove(market.underlyingToken, market, setApproveTxHash, resetFirst)

  const {
    mutateAsync: repayAndProcess,
    isPending: isProcessing,
    isSuccess: isProcessed,
    isError: IsProcessedError,
  } = useProcessUnpaidWithdrawalBatch(marketAccount, setRepayTxHash)

  const getMarketValues = () => {
    const values = []
    if (market) {
      if (market.normalizedPendingWithdrawals.gt(0)) {
        values.push({
          name: "Pending Withdrawals",
          value: formatTokenWithCommas(market.normalizedPendingWithdrawals, {
            withSymbol: true,
          }),
        })
      }

      if (market.normalizedUnclaimedWithdrawals.gt(0)) {
        values.push({
          name: "Unclaimed Withdrawals",
          value: formatTokenWithCommas(market.normalizedUnclaimedWithdrawals, {
            withSymbol: true,
          }),
        })
      }

      if (market.outstandingDebt.gt(0)) {
        values.push({
          name: "Remaining Loan",
          value: formatTokenWithCommas(
            market.underlyingToken.getAmount(market.outstandingTotalSupply.raw),
            {
              withSymbol: true,
            },
          ),
        })
      }

      // protocol fees
      if (market.lastAccruedProtocolFees.gt(0)) {
        values.push({
          name: "Protocol Fees",
          value: formatTokenWithCommas(market.lastAccruedProtocolFees, {
            withSymbol: true,
          }),
        })
      }
    }
    return values
  }

  const marketValues = getMarketValues()

  // const breakdown = market.getTotalDebtBreakdown()

  const total =
    market?.outstandingDebt.gt(0) &&
    formatTokenWithCommas(market?.outstandingDebt, { withSymbol: true })

  let repayedModalStepTypo = {
    title: "",
    subtitle: "",
  }

  if (isProcessed) {
    repayedModalStepTypo = {
      title: `${total} ${market.underlyingToken.symbol} was successfully repaid.`,
      subtitle: t("marketDetails.borrower.modals.terminate.successSubtitle"),
    }
  } else if (IsProcessedError) {
    repayedModalStepTypo = {
      title: `${total} ${market.underlyingToken.symbol} wasn't repaid.`,
      subtitle: t("marketDetails.borrower.modals.terminate.errorSubtitle"),
    }
  }

  const terminateMarketStep = marketAccount.previewCloseMarket()

  const handleApprove = () => {
    if (terminateMarketStep?.status === "InsufficientAllowance") {
      approve(terminateMarketStep.outstanding)
        .then(() => modal.setFlowStep(TerminateModalSteps.approved))
        .catch((err) => console.log(err))
    }
  }

  const handleRepay = () => {
    const repayAmount = minTokenAmount(
      market.outstandingDebt,
      market.underlyingToken.getAmount(marketAccount.underlyingApproval),
    )
    modal.setFlowStep(TerminateModalSteps.repayLoading)
    repayAndProcess({
      tokenAmount: repayAmount,
      // Per-tx cap, not the snapshot batch count: headroom is a no-op on-chain
      // and a snapshot can go stale or be empty on data sources blind to the
      // stored FIFO.
      maxBatches: MAX_UNPAID_BATCHES_PER_SETTLEMENT_TX,
    })
      .catch((err) => console.log(err))
      .finally(() => modal.setFlowStep(TerminateModalSteps.repayed))
  }

  const handleTerminateMarket = () => {
    modal.setFlowStep(TerminateModalSteps.terminateLoading)
    terminateFunc()
      .catch((err) => console.log(err))
      .finally(() => modal.setFlowStep(TerminateModalSteps.final))
  }

  const disableApprove =
    isApproving ||
    !(terminateMarketStep.status === CloseMarketStatus.InsufficientAllowance)

  const disableRepay =
    terminateMarketStep?.status === "InsufficientAllowance" ||
    isApproveError ||
    isApproving
  const disableTerminate =
    terminateMarketStep?.status !== CloseMarketStatus.Ready || isProcessing

  const IsTxApproved =
    terminateMarketStep?.status === "Ready" ||
    terminateMarketStep?.status === "UnpaidWithdrawalBatches"

  const isLoading = isProcessing || isTerminating

  const showTerminateForm = !(
    modal.closedModalStep ||
    modal.repayedStep ||
    isProcessing ||
    isTerminating ||
    successPopup ||
    errorPopup
  )

  const showRepayedPopup = !(
    modal.closedModalStep ||
    modal.gettingValueStep ||
    modal.approvedStep ||
    isProcessing ||
    isTerminating ||
    successPopup ||
    errorPopup
  )

  useEffect(() => {
    if (isOpen) {
      modal.setFlowStep(TerminateModalSteps.gettingValues)
    } else {
      modal.setFlowStep(TerminateModalSteps.closedModal)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  const handleHeaderBackClick = () => {
    if (modal.flowStep <= TerminateModalSteps.gettingValues) {
      onClose()
      return
    }

    modal.handleClickBack()
  }

  return (
    <Dialog
      open={isModalOpen}
      onClose={onClose}
      PaperProps={{
        sx: TerminateDialogContainer,
      }}
    >
      {(showTerminateForm || showRepayedPopup) && (
        <TxModalHeader
          title={t("marketDetails.borrower.modals.terminate.terminateMarket")}
          arrowOnClick={modal.hideArrowButton ? null : handleHeaderBackClick}
          crossOnClick={modal.hideCrossButton ? null : onClose}
        />
      )}

      {showTerminateForm && (
        <Box width="100%" height="100%" padding="0 24px">
          <Box sx={TerminateAlertContainer}>
            <Typography color={COLORS.blueRibbon} variant="text3">
              {t("marketDetails.borrower.modals.terminate.repayRemaining")}
            </Typography>
            <Typography color={COLORS.blueRibbon} variant="text3">
              {t("common.buttons.learnMore")}
            </Typography>
          </Box>

          <Typography variant="text2">
            {t("marketDetails.borrower.modals.terminate.debts")}
          </Typography>

          <Box sx={TerminateDetailsContainer}>
            {marketValues.map((value) => (
              <Box
                key={value.name}
                sx={{ display: "flex", justifyContent: "space-between" }}
              >
                <Typography color={COLORS.santasGrey} variant="text3">
                  {value.name}
                </Typography>
                <Typography variant="text3" color={COLORS.dullRed} noWrap>
                  {value.value}
                </Typography>
              </Box>
            ))}
          </Box>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              padding: "0 16px",
              marginTop: "8px",
            }}
          >
            <Typography variant="text3">{t("common.labels.total")}</Typography>
            <Typography variant="text3" noWrap color={COLORS.dullRed}>
              {formatTokenWithCommas(market.totalDebts, {
                withSymbol: true,
              })}
            </Typography>
          </Box>

          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              paddingRight: "16px",
              marginTop: "8px",
            }}
          >
            <Typography variant="text2">
              {t("marketDetails.borrower.modals.terminate.totalAssets")}
            </Typography>

            <Typography variant="text2" noWrap color="green">
              {formatTokenWithCommas(market.totalAssets, {
                withSymbol: true,
              })}
            </Typography>
          </Box>

          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              paddingRight: "16px",
              marginTop: "8px",
            }}
          >
            <Typography variant="text2">
              {t("marketDetails.borrower.modals.terminate.remainingDebt")}
            </Typography>
            <Typography variant="text2" noWrap color={COLORS.dullRed}>
              {formatTokenWithCommas(market.outstandingDebt, {
                withSymbol: true,
              })}
            </Typography>
          </Box>

          {terminateMarketStep.status ===
            CloseMarketStatus.InsufficientBalance && (
            <Box
              sx={{
                paddingY: "8px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                marginTop: "8px",
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  paddingRight: "16px",
                }}
              >
                <Typography variant="text1">
                  {t("common.fields.balance")}
                </Typography>
                <Typography variant="text1" noWrap color={COLORS.blueRibbon}>
                  {formatTokenWithCommas(marketAccount.underlyingBalance, {
                    withSymbol: true,
                  })}
                </Typography>
              </Box>

              <Typography variant="text1">
                {t(
                  "marketDetails.borrower.insufficientBalanceRepayRemainingDebts",
                )}
              </Typography>
            </Box>
          )}
        </Box>
      )}

      {showRepayedPopup && (
        <>
          <Box width="100%" height="100%" sx={RepayedModalContainer}>
            <Box sx={RepayedTypoContainer}>
              <Typography variant="text1">
                {repayedModalStepTypo.title}
              </Typography>
              <Typography
                variant="text3"
                sx={{
                  color: COLORS.santasGrey,
                  width: "250px",
                  textAlign: "center",
                }}
              >
                {repayedModalStepTypo.subtitle}
              </Typography>
            </Box>
          </Box>

          {repayTxHash !== "" && modal.repayedStep && (
            <LinkGroup
              type="etherscan"
              linkValue={getTxUrl(repayTxHash as string)}
              groupSX={{ padding: "8px", marginBottom: "8px" }}
            />
          )}

          <Box padding="0 24px">
            <Button
              variant="contained"
              size="large"
              sx={{ marginTop: "auto" }}
              onClick={isProcessed ? handleTerminateMarket : handleRepay}
              fullWidth
            >
              {isProcessed
                ? t("marketDetails.borrower.modals.terminate.terminateMarket")
                : t("common.buttons.tryAgain")}
            </Button>
          </Box>
        </>
      )}

      {isLoading && <LoadingModal txHash={terminateTxHash} />}
      {successPopup && !isLoading && (
        <SuccessModal onClose={onClose} txHash={terminateTxHash} />
      )}
      {errorPopup && !isLoading && (
        <ErrorModal
          onTryAgain={handleTerminateMarket}
          onClose={onClose}
          txHash={terminateTxHash}
        />
      )}

      {approveTxHash !== "" && modal.approvedStep && (
        <LinkGroup
          type="etherscan"
          linkValue={getTxUrl(approveTxHash as string)}
          groupSX={{ padding: "8px", marginBottom: "8px" }}
        />
      )}

      <TxModalFooter
        mainBtnText={t(
          "marketDetails.borrower.modals.terminate.repayAndTerminate",
        )}
        secondBtnText={
          IsTxApproved
            ? t("common.buttons.approved")
            : t("common.buttons.approve")
        }
        mainBtnOnClick={handleTerminateMarket}
        secondBtnOnClick={handleApprove}
        disableMainBtn={disableTerminate}
        disableSecondBtn={disableApprove}
        secondBtnLoading={isApproving}
        hideButtons={!showTerminateForm}
      />
    </Dialog>
  )
}

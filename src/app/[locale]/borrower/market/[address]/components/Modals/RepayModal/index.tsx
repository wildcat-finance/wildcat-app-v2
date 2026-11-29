import React, { ChangeEvent, useEffect, useMemo, useState } from "react"

import {
  Box,
  Button,
  Dialog,
  SvgIcon,
  Tab,
  Tabs,
  Typography,
} from "@mui/material"
import { TokenAmount } from "@wildcatfi/wildcat-sdk"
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
import { useApprove } from "@/app/[locale]/borrower/market/[address]/hooks/useGetApproval"
import { useRepay } from "@/app/[locale]/borrower/market/[address]/hooks/useRepay"
import Arrow from "@/assets/icons/arrowLeft_icon.svg"
import { LinkGroup } from "@/components/LinkComponent"
import { NumberTextField } from "@/components/NumberTextfield"
import { TextfieldButton } from "@/components/TextfieldAdornments/TextfieldButton"
import { TxModalFooter } from "@/components/TxModalComponents/TxModalFooter"
import { TxModalHeader } from "@/components/TxModalComponents/TxModalHeader"
import { useBlockExplorer } from "@/hooks/useBlockExplorer"
import { useScreenedSafeAppsSDK as useSafeAppsSDK } from "@/hooks/useScreenedSafeAppsSDK"
import { COLORS } from "@/theme/colors"
import { isUSDTLikeToken } from "@/utils/constants"
import { SDK_ERRORS_MAPPING } from "@/utils/errors"
import { formatTokenWithCommas } from "@/utils/formatters"

import { RepayModalProps } from "./interface"
import { DaysSubtitle, PenaltyRepayBtn, PenaltyRepayBtnIcon } from "./style"

const SECONDS_IN_DAY = 24 * 60 * 60
export const RepayModal = ({
  buttonType = "marketHeader",
  marketAccount,
  disableRepayBtn,
}: RepayModalProps) => {
  const { t } = useTranslation()
  const [type, setType] = React.useState<"sum" | "days">("sum")

  const { connected: isConnectedToSafe } = useSafeAppsSDK()

  const [amount, setAmount] = useState("")
  const [days, setDays] = useState("")
  const [maxRepayAmount, setMaxRepayAmount] = useState<TokenAmount>()
  const [finalRepayAmount, setFinalRepayAmount] = useState<TokenAmount>()

  const [showSuccessPopup, setShowSuccessPopup] = useState(false)
  const [showErrorPopup, setShowErrorPopup] = useState(false)
  const [justApprovedAmount, setJustApprovedAmount] = useState<TokenAmount>()

  const [txHash, setTxHash] = useState<string | undefined>("")

  const modal = useApprovalModal(
    setShowSuccessPopup,
    setShowErrorPopup,
    setAmount,
    setTxHash,
  )

  const { market } = marketAccount
  const { getTxUrl } = useBlockExplorer()

  const smallestTokenAmountValue = market.underlyingToken.parseAmount(
    "0.00001".replace(/,/g, ""),
  )

  const isTooSmallOutstandingDebt: boolean =
    market.outstandingDebt.lt(smallestTokenAmountValue) &&
    !market.outstandingDebt.eq(0)

  const handleClickTooSmallTextfield = () => {
    if (isTooSmallOutstandingDebt && maxRepayAmount) {
      setMaxRepayAmount(undefined)
    }
  }

  const {
    mutate: repay,
    isPending: isRepaying,
    isSuccess: isRepaid,
    isError: isRepayError,
  } = useRepay(marketAccount, setTxHash, true)
  const { mutateAsync: approve, isPending: isApproving } = useApprove(
    market.underlyingToken,
    market,
    setTxHash,
  )

  const handleChangeTabs = (
    event: React.SyntheticEvent,
    newType: "sum" | "days",
  ) => {
    setType(newType)
    setAmount("")
    setMaxRepayAmount(undefined)
    setDays("")
    setFinalRepayAmount(undefined)
  }

  const handleOpenModal = () => {
    setType("sum")
    setDays("")
    setFinalRepayAmount(undefined)
    setJustApprovedAmount(undefined)
    modal.handleOpenModal()
  }

  const isRepayByDays = type === "days"

  const repayTokenAmount = useMemo(
    () => market.underlyingToken.parseAmount(amount.replace(/,/g, "") || "0"), // delete commas
    [amount, market.underlyingToken],
  )

  const repayDaysAmount = market.repayRequiredForDuration(
    Number(days) * SECONDS_IN_DAY,
  )

  const quotedRepayAmount = isRepayByDays
    ? repayDaysAmount
    : maxRepayAmount || repayTokenAmount
  const repayAmount = finalRepayAmount || quotedRepayAmount

  const repayStep = marketAccount.previewRepay(repayAmount).status

  const isAllowanceSufficient =
    marketAccount.isApprovedFor(repayAmount) ||
    (justApprovedAmount && justApprovedAmount.gte(repayAmount))

  // const getRepayStep = (inputAmount: TokenAmount) => {
  //   if (market.isClosed) return { status: RepayStatus.MarketClosed }
  //   if (inputAmount.gt(marketAccount.underlyingBalance)) {
  //     return { status: RepayStatus.InsufficientBalance }
  //   }
  //   if (marketAccount.isApprovedFor(inputAmount)) {
  //     return { status: RepayStatus.InsufficientAllowance }
  //   }
  //   if (inputAmount.gt(market.outstandingDebt.raw)) {
  //     return { status: RepayStatus.ExceedsOutstandingDebt }
  //   }
  //   return { status: RepayStatus.Ready }
  // }
  //
  // const repayStep = getRepayStep(finalRepayAmount || repayAmount).status

  const handleRepay = () => {
    setTxHash("")
    repay(repayAmount)
  }

  const handleApprove = async () => {
    setTxHash("")
    if (isAllowanceSufficient) return

    const approvalAmount = repayAmount
    if (isRepayByDays) setFinalRepayAmount(approvalAmount)

    try {
      if (
        marketAccount.underlyingApproval > BigInt(0) &&
        isUSDTLikeToken(market.underlyingToken.address)
      ) {
        await approve(approvalAmount.token.getAmount(0))
      }
      await approve(approvalAmount)

      // Repay-by-days quotes accrue continuously. Once approved, keep using
      // the exact quote the wallet approved until the user changes the input.
      setJustApprovedAmount(approvalAmount)
      if (approvalAmount.gt(marketAccount.underlyingBalance)) {
        setAmount("")
        setDays("")
        setFinalRepayAmount(undefined)
      }
      modal.setFlowStep(ModalSteps.gettingValues)
    } catch {
      if (isRepayByDays) setFinalRepayAmount(undefined)
    }
  }

  const handleTryAgain = () => {
    setTxHash("")
    handleRepay()
    setShowErrorPopup(false)
  }

  const handleAmountChange = (evt: ChangeEvent<HTMLInputElement>) => {
    const { value } = evt.target
    setAmount(value)
    setMaxRepayAmount(undefined)
    setFinalRepayAmount(undefined)
  }

  const handleClickMaxAmount = () => {
    setAmount(formatTokenWithCommas(market.outstandingDebt))
    setMaxRepayAmount(market.outstandingDebt)
    setFinalRepayAmount(undefined)
  }

  const handleDaysChange = (evt: ChangeEvent<HTMLInputElement>) => {
    const { value } = evt.target
    setDays(value)
    setFinalRepayAmount(undefined)
  }

  const mustResetAllowance =
    repayStep === "InsufficientAllowance" &&
    marketAccount.underlyingApproval > BigInt(0) &&
    isUSDTLikeToken(market.underlyingToken.address)

  const disableApprove =
    market.isClosed ||
    repayAmount.eq(0) ||
    repayStep === "Ready" ||
    isAllowanceSufficient ||
    isApproving

  const disableRepay =
    market.isClosed ||
    repayAmount.eq(0) ||
    (repayStep === "InsufficientAllowance" && !isConnectedToSafe) ||
    repayStep === "InsufficientBalance" ||
    isApproving

  const isApprovedButton =
    isAllowanceSufficient && !repayAmount.eq(0) && !isApproving

  const showForm = !(isRepaying || showSuccessPopup || showErrorPopup)

  const displayableSeconds =
    market.secondsBeforeDelinquency > 0 &&
    market.secondsBeforeDelinquency < Number.MAX_SAFE_INTEGER

  const remainingInterest =
    market.totalDebts.gt(0) && !market.isClosed && displayableSeconds
      ? humanizeDuration(market.secondsBeforeDelinquency * 1000, {
          round: true,
          largest: 1,
        })
      : ""

  const amountInputLabel = isRepayByDays
    ? `${t("marketDetails.borrower.modals.repay.interestRemaining")}${
        remainingInterest ? ` ${remainingInterest}` : ""
      }`
    : `${t("marketDetails.borrower.modals.repay.upTo")} ${formatTokenWithCommas(
        market.outstandingDebt,
        {
          withSymbol: true,
        },
      )}`

  const amountInputValue = isRepayByDays ? days : amount

  const amountInputOnChange = isRepayByDays
    ? handleDaysChange
    : handleAmountChange

  const amountInputAdornment = isRepayByDays ? (
    <Typography
      variant="text3"
      color={COLORS.santasGrey}
      sx={{ padding: "0 12px" }}
    >{`~ ${formatTokenWithCommas(repayAmount)} ${
      market.underlyingToken.symbol
    }`}</Typography>
  ) : (
    <TextfieldButton
      buttonText={t("common.buttons.max")}
      onClick={handleClickMaxAmount}
    />
  )

  useEffect(() => {
    if (isRepayError) {
      setShowErrorPopup(true)
    }
    if (isRepaid) {
      setShowSuccessPopup(true)
      setShowErrorPopup(false)
    }
  }, [isRepayError, isRepaid])

  const [repayError, setRepayError] = useState<string | undefined>()

  useEffect(() => {
    if (
      !isRepayByDays &&
      (amount === "" || amount === "0" || repayStep === "Ready")
    ) {
      setRepayError(undefined)
      return
    }

    if (
      isRepayByDays &&
      (days === "" || days === "0" || repayStep === "Ready")
    ) {
      setRepayError(undefined)
      return
    }

    if (repayStep === "InsufficientAllowance") {
      // warn approval is larger than balance
      if (repayAmount.gt(marketAccount.underlyingBalance)) {
        setRepayError(t("marketDetails.borrower.modals.repay.exceedsBalance"))
      } else {
        // amount is within balance, just needs approval
        setRepayError(undefined)
      }
      return
    }

    // when amount > outstanding debt, also check allowance
    if (repayStep === "InsufficientBalance") {
      if (!isAllowanceSufficient) {
        // needs approval - friendly message
        setRepayError(t("marketDetails.borrower.modals.repay.exceedsBalance"))
      } else {
        // has approval but truly insufficient balance
        setRepayError(SDK_ERRORS_MAPPING.repay[repayStep])
      }
      return
    }

    // can do better later?
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-expect-error
    setRepayError(SDK_ERRORS_MAPPING.repay[repayStep])
  }, [
    repayStep,
    amount,
    days,
    isRepayByDays,
    isAllowanceSufficient,
    repayAmount,
    marketAccount.underlyingBalance,
  ])

  const { open, closedModalStep } = modal

  useEffect(() => {
    setMaxRepayAmount(undefined)
  }, [open, closedModalStep])

  // clear optimistic approval when real approval data catches up
  useEffect(() => {
    if (
      justApprovedAmount &&
      marketAccount.underlyingApproval >= justApprovedAmount.raw
    ) {
      setJustApprovedAmount(undefined)
    }
  }, [marketAccount.underlyingApproval, justApprovedAmount])

  return (
    <>
      {buttonType === "marketHeader" && (
        <Button
          onClick={handleOpenModal}
          variant="contained"
          size="large"
          sx={{ width: "152px" }}
          disabled={disableRepayBtn}
        >
          {t("marketDetails.borrower.modals.repay.repay")}
        </Button>
      )}

      {buttonType === "withdrawalTable" && (
        <Button
          onClick={handleOpenModal}
          variant="contained"
          size="small"
          sx={PenaltyRepayBtn}
          disabled={disableRepayBtn}
        >
          {t("marketDetails.borrower.modals.repay.repay")}
          <SvgIcon fontSize="tiny" sx={PenaltyRepayBtnIcon}>
            <Arrow />
          </SvgIcon>
        </Button>
      )}

      <Dialog
        open={modal.isModalOpen}
        onClose={isRepaying ? undefined : modal.handleCloseModal}
        sx={TxModalDialog}
      >
        {showForm && (
          <TxModalHeader
            title={t("marketDetails.borrower.modals.repay.repay")}
            arrowOnClick={
              modal.hideArrowButton || !showForm ? null : modal.handleClickBack
            }
            crossOnClick={modal.hideCrossButton ? null : modal.handleCloseModal}
          />
        )}

        {showForm && (
          <Box width="100%" height="100%" padding="0 24px">
            {marketAccount.market.isInRepayment && (
              <Typography variant="text3" component="p" sx={{ my: "16px" }}>
                {t("marketDetails.repayment.repayNotice")}
              </Typography>
            )}
            {modal.gettingValueStep && (
              <Tabs
                value={type}
                onChange={handleChangeTabs}
                aria-label={t("marketDetails.borrower.repayType")}
                className="contained"
                sx={{
                  width: "100%",
                }}
              >
                <Tab
                  value="sum"
                  label={t("marketDetails.borrower.sum")}
                  className="contained"
                  sx={{ width: "196px" }}
                />
                <Tab
                  value="days"
                  label={t("marketDetails.borrower.days")}
                  className="contained"
                  sx={{ width: "196px" }}
                />
              </Tabs>
            )}

            {isRepayByDays && modal.gettingValueStep && (
              <Typography variant="text4" sx={DaysSubtitle}>
                {t("marketDetails.borrower.modals.repay.daysSubtitle")}
              </Typography>
            )}

            {modal.approvedStep && (
              <Box sx={TxModalInfoItem} padding="0 16px" marginBottom="8px">
                <Typography variant="text3" sx={TxModalInfoTitle}>
                  {t("marketDetails.borrower.modals.repay.repaySum")}
                </Typography>
                <Typography variant="text3">
                  {isTooSmallOutstandingDebt
                    ? "< 0.00001"
                    : formatTokenWithCommas(repayAmount)}{" "}
                  {market.underlyingToken.symbol}
                </Typography>
              </Box>
            )}

            <Box
              sx={TxModalInfoItem}
              marginTop={modal.approvedStep ? "8px" : "24px"}
              padding="0 16px"
            >
              <Typography variant="text3" sx={TxModalInfoTitle}>
                {t("marketDetails.borrower.modals.repay.repaySum")}{" "}
                {modal.approvedStep &&
                  t("marketDetails.borrower.modals.repay.afterTransaction")}
              </Typography>
              <Typography variant="text3">
                {isTooSmallOutstandingDebt
                  ? `< 0.00001 ${market.underlyingToken.symbol}`
                  : formatTokenWithCommas(
                      (() => {
                        if (modal.approvedStep) {
                          if (
                            repayTokenAmount.raw >= market.outstandingDebt.raw
                          ) {
                            return market.underlyingToken.getAmount(0)
                          }
                          return market.outstandingDebt.sub(
                            maxRepayAmount || repayTokenAmount,
                          )
                        }
                        return market.outstandingDebt
                      })(),
                      { withSymbol: true },
                    )}
              </Typography>
            </Box>

            {modal.gettingValueStep && (
              <Box>
                {/* 
                  // these are helpful for debugging and will show balance / approvals
                  <Box sx={TxModalInfoItem} padding="0 16px" marginBottom="8px">
                  <Typography variant="text3" sx={TxModalInfoTitle}>
                    Current balance
                  </Typography>
                  <Typography variant="text3">
                    {formatTokenWithCommas(marketAccount.underlyingBalance, {
                      withSymbol: true,
                    })}
                  </Typography>
                </Box>
                <Box sx={TxModalInfoItem} padding="0 16px" marginBottom="20px">
                  <Typography variant="text3" sx={TxModalInfoTitle}>
                    Current allowance
                  </Typography>
                  <Typography variant="text3">
                    {formatTokenWithCommas(
                      market.underlyingToken.getAmount(
                        marketAccount.underlyingApproval,
                      ),
                      { withSymbol: true },
                    )}
                  </Typography>
                </Box> */}

                <NumberTextField
                  label={amountInputLabel}
                  size="medium"
                  style={{ width: "100%", marginTop: "20px" }}
                  value={amountInputValue}
                  onChange={amountInputOnChange}
                  onClick={
                    isTooSmallOutstandingDebt
                      ? handleClickTooSmallTextfield
                      : undefined
                  }
                  endAdornment={amountInputAdornment}
                  disabled={isApproving}
                  max={type === "days" ? 100000000 : undefined}
                  // decimalScale={2}
                  error={
                    !!repayError &&
                    (repayStep !== "InsufficientBalance" ||
                      isAllowanceSufficient)
                  }
                  helperText={repayError}
                />

                {isTooSmallOutstandingDebt &&
                  !!maxRepayAmount &&
                  !isRepayByDays && (
                    <Box
                      sx={{
                        width: "fit-content",
                        backgroundColor: COLORS.white,
                        padding: "2px",
                        position: "relative",
                        bottom: "36.7px",
                        left: "14px",
                      }}
                    >
                      <Typography variant="text2">{"< 0.00001"}</Typography>
                    </Box>
                  )}
              </Box>
            )}
          </Box>
        )}

        {isRepaying && <LoadingModal txHash={txHash} />}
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

        {txHash !== "" && showForm && (
          <LinkGroup
            type="etherscan"
            linkValue={getTxUrl(txHash as string)}
            groupSX={{ padding: "8px", marginBottom: "8px" }}
          />
        )}

        {mustResetAllowance && (
          <Box width="100%" height="100%" padding="0 24px">
            <Typography variant="text3" color={COLORS.dullRed}>
              {t("modals.shared.allowanceReset.existing", {
                amount: market.underlyingToken
                  .getAmount(marketAccount.underlyingApproval)
                  .format(market.underlyingToken.decimals, true),
              })}
              <br />
              {t("modals.shared.allowanceReset.mustReset", {
                token: market.underlyingToken.symbol,
              })}
              <br />
              {t("common.labels.willPromptedExecuteTwoApproval")}
            </Typography>
          </Box>
        )}

        <TxModalFooter
          mainBtnText="Repay"
          secondBtnText={
            // eslint-disable-next-line no-nested-ternary
            isConnectedToSafe
              ? undefined
              : isApprovedButton
                ? t("common.buttons.approved")
                : t("common.buttons.approve")
          }
          secondBtnIcon={isApprovedButton && !isConnectedToSafe}
          mainBtnOnClick={handleRepay}
          secondBtnOnClick={handleApprove}
          disableMainBtn={disableRepay}
          disableSecondBtn={disableApprove}
          secondBtnLoading={isApproving}
          hideButtons={!showForm}
        />
      </Dialog>
    </>
  )
}

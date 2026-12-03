import React, {
  ChangeEvent,
  Dispatch,
  SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import {
  Box,
  Button,
  Dialog,
  Divider,
  FormControlLabel,
  SvgIcon,
  Tooltip,
  Typography,
} from "@mui/material"
import {
  DepositStatus,
  Signer,
  HooksKind,
  TokenAmount,
} from "@wildcatfi/wildcat-sdk"
import { useTranslation } from "react-i18next"
import { useAccount } from "wagmi"

import { useApprovalModal } from "@/app/[locale]/borrower/market/[address]/components/Modals/hooks/useApprovalModal"
import { useApprove } from "@/app/[locale]/borrower/market/[address]/hooks/useGetApproval"
import { BorrowerPenaltyWarning } from "@/app/[locale]/lender/market/[address]/components/BorrowerPenaltyWarning"
import { useGetBorrowerProfile } from "@/app/[locale]/lender/profile/hooks/useGetBorrowerProfile"
import Alert from "@/assets/icons/circledAlert_icon.svg"
import Clock from "@/assets/icons/clock_icon.svg"
import ExtendedCheckbox from "@/components/@extended/ExtendedСheckbox"
import { DepositAlert } from "@/components/DepositAlert"
import { LinkGroup } from "@/components/LinkComponent"
import { TransactionHeader } from "@/components/Mobile/TransactionHeader"
import { NumberTextField } from "@/components/NumberTextfield"
import { PeriodicWithdrawalWindowNotice } from "@/components/PeriodicWithdrawalWindowNotice"
import { TextfieldButton } from "@/components/TextfieldAdornments/TextfieldButton"
import { TextfieldChip } from "@/components/TextfieldAdornments/TextfieldChip"
import { toastError } from "@/components/Toasts"
import { TooltipButton } from "@/components/TooltipButton"
import { Trans } from "@/components/Translation"
import { TxModalFooter } from "@/components/TxModalComponents/TxModalFooter"
import { TxModalHeader } from "@/components/TxModalComponents/TxModalHeader"
import { TxStatusPanel, TxStatusSheet } from "@/components/TxStatusPanel"
import { useBlockExplorer } from "@/hooks/useBlockExplorer"
import { useDepositAgreementGate } from "@/hooks/useDepositAgreementGate"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { useScreenedSafeAppsSDK as useSafeAppsSDK } from "@/hooks/useScreenedSafeAppsSDK"
import { COLORS } from "@/theme/colors"
import {
  hasManuallyDisabledMarketActions,
  isUSDTLikeToken,
} from "@/utils/constants"
import { describeLenderError } from "@/utils/contractErrors"
import { fillMaxDepositInput } from "@/utils/depositMaxFill"
import { SDK_ERRORS_MAPPING } from "@/utils/errors"
import {
  formatBps,
  formatTokenWithCommas,
  formatUtcMaturity,
} from "@/utils/formatters"
import {
  isRevolvingAprMarket,
  projectRevolvingLenderAprBips,
} from "@/utils/marketApr"
import { acceptsKycForDeposit } from "@/utils/marketCapabilities"
import { getStepProgress } from "@/utils/stepProgress"

import { EarningsProjection } from "./EarningsProjection"
import { DepositModalProps } from "./interface"
import { useDepositGate } from "./useDepositGate"
import { type DepositRequest, useDeposit } from "../../../hooks/useDeposit"
import { NonMlaAcknowledgementModal } from "../NonMlaAcknowledgementModal"

type BorrowerIdentityDisclosureProps = {
  legalName: string | undefined
  alias: string | undefined
}

const DEPOSIT_FLOW_STEPS = 3

const BorrowerIdentityDisclosure = ({
  legalName,
  alias,
}: BorrowerIdentityDisclosureProps) => {
  const { t } = useTranslation()
  const isMobile = useMobileResolution()

  if (!legalName) return null

  const items = [
    {
      label: t("common.fields.legalName"),
      value: legalName,
    },
    ...(alias
      ? [
          {
            label: t("common.fields.alias"),
            value: alias,
          },
        ]
      : []),
  ]

  return (
    <Box>
      <Typography variant={isMobile ? "mobText2" : "text1"}>
        {t("marketDetails.lender.depositingFollowingBorrower")}
      </Typography>

      <Box
        sx={{
          width: "100%",
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          marginTop: isMobile ? "8px" : "12px",
          marginBottom: isMobile ? "20px" : "28px",
        }}
      >
        {items.map(({ label, value }) => (
          <Box
            key={label}
            sx={{
              display: "flex",
              alignItems: "flex-start",
              flexWrap: "wrap",
              gap: "4px",
            }}
          >
            <Typography
              variant={isMobile ? "mobText3" : "text3"}
              color={COLORS.blackRock}
              sx={{ opacity: 0.8 }}
            >
              {`${label}:`}
            </Typography>

            <Typography variant={isMobile ? "mobText3" : "text3"}>
              {value}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  )
}

export const DepositModal = ({
  marketAccount,
  isMobileOpen,
  setIsMobileOpen,
  setIsMobileAcknowledgementOpen,
  isMarketDefaulted,
  isDefaultStatusUnknown,
  borrowerPenaltyWarningState,
  refreshBorrowerPenaltyWarning,
}: DepositModalProps) => {
  const isMobile = useMobileResolution()

  const { t } = useTranslation()
  const { getTxUrl } = useBlockExplorer()

  const { market } = marketAccount
  const { address: connectedAddress } = useAccount()
  const {
    touGateState,
    isWrongNetwork,
    isSelectionMismatch,
    isAgreementFetching,
    refetchAgreementStatus,
  } = useNetworkGate({
    desiredChainId: market.chainId,
    agreementParty: "Lender",
  })
  const touActionBlocked = touGateState !== "unblocked"
  const touRetryAvailable = touGateState === "unknown" && !isAgreementFetching
  const networkActionBlocked = isWrongNetwork || isSelectionMismatch
  const accountActionBlocked =
    !connectedAddress ||
    connectedAddress.toLowerCase() !== marketAccount.account.toLowerCase()

  const { data: borrowerProfile } = useGetBorrowerProfile(
    market.chainId,
    market.borrower as `0x${string}`,
  )

  const borrowerLegalName = borrowerProfile?.name?.trim()
  const borrowerAlias = borrowerProfile?.alias?.trim()
  const displayedBorrowerAlias =
    borrowerLegalName &&
    borrowerAlias &&
    borrowerAlias.toLowerCase() !== borrowerLegalName.toLowerCase()
      ? borrowerAlias
      : undefined

  const [amount, setAmount] = useState("")
  // The Max fill currently standing in the field: its display string plus the
  // exact TokenAmount behind it, so the deposit carries the true value rather
  // than its five-decimal rendering. Null while the lender types their own
  // amount. (product#608)
  const [maxFill, setMaxFill] = useState<{
    display: string
    amount: TokenAmount
  } | null>(null)

  // Every reset path has to drop the Max fill along with the string, or the
  // field would keep displaying the fill over a cleared amount.
  const resetAmount = useCallback<Dispatch<SetStateAction<string>>>((value) => {
    setMaxFill(null)
    setAmount(value)
  }, [])

  const maxDepositAmount = marketAccount.maximumDeposit
  const maxDepositRaw = maxDepositAmount.raw.toString()
  const maxDepositFill = fillMaxDepositInput(maxDepositAmount)
  const showMaxButton = maxDepositFill !== null
  const handleClickMaxAmount = () => {
    if (maxDepositFill === null) return
    setAmount(maxDepositFill)
    setMaxFill({ display: maxDepositFill, amount: maxDepositAmount })
  }

  const depositsBlocked = isMarketDefaulted || isDefaultStatusUnknown

  const [depositError, setDepositError] = useState<string | undefined>()

  const { connected: isConnectedToSafe } = useSafeAppsSDK()

  const [showSuccessPopup, setShowSuccessPopup] = useState(false)
  const [showErrorPopup, setShowErrorPopup] = useState(false)

  const [txHash, setTxHash] = useState<string | undefined>("")

  const {
    mutate: deposit,
    isPending: isDepositing,
    isSuccess: isDeposed,
    isError: isDepositError,
    error: depositFailure,
    variables: attemptedDeposit,
    reset: resetDeposit,
  } = useDeposit(marketAccount, setTxHash)

  const { mutateAsync: approve, isPending: isApproving } = useApprove(
    market.underlyingToken,
    market,
    setTxHash,
  )

  const modal = useApprovalModal(
    setShowSuccessPopup,
    setShowErrorPopup,
    resetAmount,
    setTxHash,
  )

  const [verifiedBorrowerPenaltyWarningState, setVerifiedPenaltyWarningState] =
    useState<typeof borrowerPenaltyWarningState>()
  const [isBorrowerPenaltyCheckPending, setIsBorrowerPenaltyCheckPending] =
    useState(false)
  const borrowerPenaltyCheckInFlight = useRef(false)
  const effectiveBorrowerPenaltyWarningState =
    verifiedBorrowerPenaltyWarningState ?? borrowerPenaltyWarningState
  const showBorrowerPenaltyWarning =
    effectiveBorrowerPenaltyWarningState === "warning"
  const borrowerPenaltyVerificationUnavailable =
    effectiveBorrowerPenaltyWarningState === "unknown"
  const showBorrowerPenaltyNotice =
    showBorrowerPenaltyWarning ||
    borrowerPenaltyVerificationUnavailable ||
    effectiveBorrowerPenaltyWarningState === "default"

  const gate = useDepositGate({
    required: showBorrowerPenaltyNotice,
    isModalOpen: modal.isModalOpen || !!isMobileOpen,
  })

  const agreementGate = useDepositAgreementGate({
    marketAddress: market.address,
    chainId: market.chainId,
    generation: market.provenance?.generation,
  })
  const [isNonMlaAcknowledgementOpen, setIsNonMlaAcknowledgementOpen] =
    useState(false)
  const [depositOpenRequested, setDepositOpenRequested] = useState(false)
  const awaitingAcknowledgementRefresh = useRef(false)
  const depositScope = [
    market.chainId,
    market.address.toLowerCase(),
    connectedAddress?.toLowerCase(),
  ].join("/")
  const previousDepositScope = useRef(depositScope)
  const agreementActionBlocked = agreementGate.state !== "satisfied"

  // user inputted amount
  const typedAmount = useMemo(
    () => marketAccount.market.underlyingToken.parseAmount(amount || "0"),
    [amount],
  )
  const depositTokenAmount = maxFill?.amount ?? typedAmount
  const minimumDeposit = market.hooksConfig?.minimumDeposit
  const isRevolving = isRevolvingAprMarket(market)
  const projectedDepositApr = useMemo(
    () =>
      isRevolving
        ? projectRevolvingLenderAprBips(market, {
            depositAmount: depositTokenAmount,
          })
        : undefined,
    [isRevolving, market, depositTokenAmount],
  )
  const projectionAprBips = projectedDepositApr
    ? projectedDepositApr.projectedAprBips
    : market.annualInterestBips

  // TODO: remove after fixing previewDeposit in wildcat.ts
  const getDepositStatus = () => {
    const status = marketAccount.depositAvailability
    if (status !== DepositStatus.Ready) return { status }
    if (depositTokenAmount.gt(market.maximumDeposit)) {
      return { status: DepositStatus.ExceedsMaximumDeposit }
    }
    if (depositTokenAmount.gt(marketAccount.underlyingBalance)) {
      return { status: DepositStatus.InsufficientBalance }
    }
    if (minimumDeposit && depositTokenAmount.lt(minimumDeposit)) {
      return { status: DepositStatus.BelowMinimumDeposit }
    }
    if (!marketAccount.isApprovedFor(depositTokenAmount)) {
      return { status: DepositStatus.InsufficientAllowance }
    }
    return { status: DepositStatus.Ready }
  }

  const depositStep = getDepositStatus().status

  const isAllowanceSufficient = marketAccount.isApprovedFor(depositTokenAmount)
  const marketActionsManuallyDisabled = hasManuallyDisabledMarketActions(
    market.borrower,
  )

  const handleAmountChange = (evt: ChangeEvent<HTMLInputElement>) => {
    const { value } = evt.target
    resetAmount(value)
  }

  const submitDeposit = (request: DepositRequest) => {
    if (
      isDepositing ||
      isApproving ||
      depositsBlocked ||
      marketActionsManuallyDisabled ||
      touActionBlocked ||
      networkActionBlocked ||
      accountActionBlocked ||
      agreementActionBlocked
    )
      return

    setTxHash("")
    setShowErrorPopup(false)
    setShowSuccessPopup(false)
    deposit(request)
  }

  const handleDeposit = () =>
    submitDeposit({
      amount: depositTokenAmount,
      mode: maxFill ? "maximum" : "exact",
    })
  const handleTryAgain = () => {
    if (attemptedDeposit) submitDeposit(attemptedDeposit)
  }

  const handleApprove = () => {
    if (
      isDepositing ||
      isApproving ||
      depositsBlocked ||
      marketActionsManuallyDisabled ||
      touActionBlocked ||
      networkActionBlocked ||
      accountActionBlocked ||
      agreementActionBlocked
    )
      return

    setTxHash("")

    if (!isAllowanceSufficient) {
      if (
        marketAccount.underlyingApproval > BigInt(0) &&
        isUSDTLikeToken(market.underlyingToken.address)
      ) {
        approve(depositTokenAmount.token.getAmount(0)).then(() => {
          approve(depositTokenAmount).then(() => {
            if (depositTokenAmount.gt(marketAccount.underlyingBalance)) {
              resetAmount("")
            }
          })
        })
      } else {
        approve(depositTokenAmount).then(() => {
          if (depositTokenAmount.gt(marketAccount.underlyingBalance)) {
            resetAmount("")
          }
        })
      }
    }
  }

  const openNonMlaAcknowledgement = () => {
    if (isMobile && setIsMobileAcknowledgementOpen) {
      if (setIsMobileOpen) setIsMobileOpen(false)
      setIsMobileAcknowledgementOpen(true)
      return
    }
    setIsNonMlaAcknowledgementOpen(true)
  }

  const openDepositModalAfterPenaltyCheck = async () => {
    if (borrowerPenaltyCheckInFlight.current) return

    borrowerPenaltyCheckInFlight.current = true
    setIsBorrowerPenaltyCheckPending(true)

    let nextState: typeof borrowerPenaltyWarningState = "unknown"
    try {
      nextState = await refreshBorrowerPenaltyWarning()
    } catch {
      nextState = "unknown"
    }

    setVerifiedPenaltyWarningState(nextState)
    setIsBorrowerPenaltyCheckPending(false)
    borrowerPenaltyCheckInFlight.current = false
    modal.handleOpenModal()
  }

  const handleOpenDepositModal = () => {
    if (touRetryAvailable) {
      toastError(t("agreement.gate.retryToast"))
      refetchAgreementStatus().catch(() => undefined)
      return
    }
    if (touActionBlocked || networkActionBlocked || accountActionBlocked) return

    if (agreementGate.state === "error") {
      setDepositOpenRequested(false)
      toastError(t("marketDetails.lender.agreementGate.retryToast"))
      agreementGate.retry().catch(() => undefined)
      return
    }

    if (agreementGate.state === "loading") {
      setDepositOpenRequested(true)
      return
    }

    if (
      agreementGate.state === "requires-borrower-mla-selection" ||
      agreementGate.state === "requires-mla-signature"
    ) {
      return
    }

    if (agreementGate.state === "requires-non-mla-acknowledgement") {
      openNonMlaAcknowledgement()
      return
    }

    openDepositModalAfterPenaltyCheck().catch(() => undefined)
  }

  const mustResetAllowance =
    !isAllowanceSufficient &&
    marketAccount.underlyingApproval > BigInt(0) &&
    isUSDTLikeToken(market.underlyingToken.address)

  const disableApprove =
    touActionBlocked ||
    networkActionBlocked ||
    accountActionBlocked ||
    agreementActionBlocked ||
    depositsBlocked ||
    marketActionsManuallyDisabled ||
    !borrowerLegalName ||
    market.isClosed ||
    depositTokenAmount.eq(0) ||
    depositTokenAmount.gt(market.maximumDeposit) ||
    isAllowanceSufficient ||
    isApproving ||
    !Signer.isSigner(market.provider)

  const disableDeposit =
    touActionBlocked ||
    networkActionBlocked ||
    accountActionBlocked ||
    agreementActionBlocked ||
    depositsBlocked ||
    marketActionsManuallyDisabled ||
    !borrowerLegalName ||
    !!depositError ||
    market.isClosed ||
    depositTokenAmount.eq(0) ||
    depositTokenAmount.gt(market.maximumDeposit) ||
    (depositStep === "InsufficientAllowance" && !isConnectedToSafe) ||
    depositStep === "InsufficientBalance" ||
    isApproving

  const isApprovedButton =
    isAllowanceSufficient && !depositTokenAmount.eq(0) && !isApproving

  const isFixedTerm = market.isInFixedTerm
  const fixedTermMaturity =
    market.hooksConfig?.kind === HooksKind.FixedTerm
      ? market.hooksConfig.fixedTermEndTime
      : undefined
  const earlyTermination =
    market.hooksConfig?.kind === HooksKind.FixedTerm
      ? market.hooksConfig.allowClosureBeforeTerm
      : false
  const earlyMaturity =
    market.hooksConfig?.kind === HooksKind.FixedTerm
      ? market.hooksConfig.allowTermReduction
      : false

  const transactionErrorMessage = depositFailure
    ? describeLenderError(
        depositFailure,
        acceptsKycForDeposit(market),
        t("marketDetails.lender.kyc.lenderHint"),
      )
    : undefined
  const showForm = !(isDepositing || showSuccessPopup || showErrorPopup)

  /**
   * The transaction view, as a single value rather than three independent
   * conditions rendered side by side. A pending transaction outranks a stored
   * outcome, and a success outranks a stale failure, so a flag left over from
   * an earlier attempt can no longer put two states on screen at once.
   */
  const txView = (() => {
    if (isDepositing) return "loading" as const
    if (showSuccessPopup) return "success" as const
    if (showErrorPopup) return "error" as const
    return null
  })()

  const [formNode, setFormNode] = useState<HTMLDivElement | null>(null)
  const [formHeight, setFormHeight] = useState<number>()

  useEffect(() => {
    if (!formNode) return undefined

    const measure = () => {
      const height = formNode.offsetHeight
      if (height > 0) setFormHeight(height)
    }
    measure()

    const observer = new ResizeObserver(measure)
    observer.observe(formNode)
    return () => observer.disconnect()
  }, [formNode])

  const underlyingBalanceIsZero = marketAccount.underlyingBalance.eq(0)

  const tooltip = underlyingBalanceIsZero
    ? t("marketDetails.lender.transactions.deposit.tooltipZeroBalance")
    : t("marketDetails.lender.transactions.deposit.tooltipAtCapacity")
  let actionTooltip = tooltip
  if (touGateState === "blocked") {
    actionTooltip = t("marketDetails.lender.touGate.blockedTooltip")
  } else if (touGateState === "unknown") {
    actionTooltip = isAgreementFetching
      ? t("agreement.gate.checking")
      : t("agreement.gate.retryTooltipTap")
  } else if (networkActionBlocked) {
    actionTooltip = t("marketDetails.lender.touGate.networkTooltip")
  } else if (agreementGate.state === "loading") {
    actionTooltip = t("marketDetails.lender.agreementGate.checkingTooltip")
  } else if (agreementGate.state === "error") {
    actionTooltip = t("marketDetails.lender.agreementGate.retryTooltip")
  } else if (agreementGate.state === "requires-borrower-mla-selection") {
    actionTooltip = t(
      "marketDetails.lender.agreementGate.borrowerIncompleteTooltip",
    )
  } else if (agreementGate.state === "requires-mla-signature") {
    actionTooltip = t("marketDetails.lender.agreementGate.mlaRequiredTooltip")
  } else if (agreementGate.state === "requires-non-mla-acknowledgement") {
    actionTooltip = t(
      "marketDetails.lender.agreementGate.acknowledgementRequiredTooltip",
    )
  }

  // The market account polls, so the maximum moves under an open modal
  // whenever another lender deposits, the borrower changes capacity, or the
  // wallet balance shifts. Follow it while the fill is untouched, or the
  // field would contradict the "Available to deposit" row directly above it
  // and "Max" would stop meaning max. Held still while a transaction is in
  // flight or the form is hidden. Retries retain the submitted request.
  useEffect(() => {
    if (!maxFill || isApproving || !showForm) return
    if (maxDepositFill === null) {
      resetAmount("")
      return
    }
    if (maxFill.amount.raw.toString() === maxDepositRaw) return
    setMaxFill({ display: maxDepositFill, amount: maxDepositAmount })
    setAmount(maxDepositFill)
    // maxDepositAmount is rebuilt on every render (marketAccount.maximumDeposit
    // is a getter over an object the poll mutates in place), so it cannot be a
    // dependency; maxDepositRaw is its stable primitive form and gates the run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    maxFill,
    maxDepositFill,
    maxDepositRaw,
    isApproving,
    showForm,
    resetAmount,
  ])

  useEffect(() => {
    if (amount === "" || amount === "0" || depositStep === "Ready") {
      setDepositError(undefined)
      return
    }

    if (depositStep === "InsufficientBalance") {
      if (isAllowanceSufficient) {
        // approval is sufficient but balance too low to deposit this amount
        setDepositError(SDK_ERRORS_MAPPING.deposit[depositStep])
      } else {
        // warn that this is above balance but you can approve if you want to
        setDepositError(
          "Amount exceeds wallet balance. You can still approve for future use",
        )
      }
      return
    }

    setDepositError(
      depositStep === "RequiresAccess" && acceptsKycForDeposit(market)
        ? t("marketDetails.lender.kyc.lenderHint")
        : SDK_ERRORS_MAPPING.deposit[depositStep],
    )
  }, [
    market,
    t,
    depositStep,
    amount,
    isAllowanceSufficient,
    marketAccount.underlyingBalance,
    market.underlyingToken.symbol,
  ])

  useEffect(() => {
    if (isMobileOpen) {
      handleOpenDepositModal()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobileOpen])

  useEffect(() => {
    if (
      touActionBlocked ||
      networkActionBlocked ||
      accountActionBlocked ||
      agreementGate.state === "error"
    ) {
      if (depositOpenRequested) setDepositOpenRequested(false)
      awaitingAcknowledgementRefresh.current = false
      return
    }

    if (!depositOpenRequested || agreementGate.state === "loading") return

    setDepositOpenRequested(false)
    if (
      agreementGate.state === "requires-borrower-mla-selection" ||
      agreementGate.state === "requires-mla-signature"
    ) {
      return
    }

    if (agreementGate.state === "satisfied") {
      awaitingAcknowledgementRefresh.current = false
      openDepositModalAfterPenaltyCheck().catch(() => undefined)
      return
    }

    if (awaitingAcknowledgementRefresh.current) return
    openNonMlaAcknowledgement()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    accountActionBlocked,
    depositOpenRequested,
    agreementGate.state,
    networkActionBlocked,
    touActionBlocked,
  ])

  useEffect(() => {
    if (!modal.isModalOpen && !isMobileOpen) return
    if (
      !touActionBlocked &&
      !networkActionBlocked &&
      !accountActionBlocked &&
      !awaitingAcknowledgementRefresh.current &&
      agreementGate.state === "requires-non-mla-acknowledgement"
    ) {
      modal.handleCloseModal()
      openNonMlaAcknowledgement()
      return
    }
    if (
      touActionBlocked ||
      networkActionBlocked ||
      accountActionBlocked ||
      agreementGate.state !== "satisfied"
    ) {
      modal.handleCloseModal()
      if (setIsMobileOpen) setIsMobileOpen(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    accountActionBlocked,
    agreementGate.state,
    isMobileOpen,
    networkActionBlocked,
    touActionBlocked,
  ])

  useEffect(() => {
    if (previousDepositScope.current === depositScope) return
    previousDepositScope.current = depositScope
    setDepositOpenRequested(false)
    setIsNonMlaAcknowledgementOpen(false)
    awaitingAcknowledgementRefresh.current = false
    resetAmount("")
    setTxHash("")
    gate.reset()
    resetDeposit()
    modal.handleCloseModal()
    if (setIsMobileOpen) setIsMobileOpen(false)
    if (setIsMobileAcknowledgementOpen) {
      setIsMobileAcknowledgementOpen(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depositScope])

  useEffect(() => {
    if (isDepositError) {
      setShowErrorPopup(true)
    }
    if (isDeposed) {
      setShowSuccessPopup(true)
    }
  }, [isDepositError, isDeposed])

  const handleModalArrowClick = () => {
    if (modal.gettingValueStep && !!setIsMobileOpen) {
      setIsMobileOpen(false)
    }
    modal.handleClickBack()
  }

  const handleCloseMobileModal = () => {
    setShowSuccessPopup(false)
    setShowErrorPopup(false)
    resetDeposit()
    modal.handleCloseModal()
    if (setIsMobileOpen) {
      setIsMobileOpen(false)
    }
  }

  const progressAmount = () => {
    if (txView === "success" || isDeposed)
      return getStepProgress(2, DEPOSIT_FLOW_STEPS)
    if (txView || isDepositError) return getStepProgress(1, DEPOSIT_FLOW_STEPS)
    return getStepProgress(0, DEPOSIT_FLOW_STEPS)
  }

  if (isMobile && isMobileOpen)
    return (
      <>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            width: "100%",
            height: "100%",
            backgroundColor: COLORS.white,
            borderRadius: "14px",
            paddingBottom: "12px",
          }}
        >
          <TransactionHeader
            label={t("marketDetails.lender.modals.deposit.title")}
            arrowOnClick={
              modal.hideArrowButton || !showForm ? null : handleModalArrowClick
            }
            crossOnClick={handleCloseMobileModal}
            progress={progressAmount()}
          />

          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              width: "100%",
              backgroundColor: COLORS.white,
              display: "flex",
              flexDirection: "column",
            }}
          >
            {showForm && showBorrowerPenaltyNotice && (
              <Box sx={{ marginTop: "24px" }}>
                <BorrowerPenaltyWarning
                  variant="modal"
                  borrowerHasDefault={
                    effectiveBorrowerPenaltyWarningState === "default"
                  }
                  verificationUnavailable={
                    borrowerPenaltyVerificationUnavailable
                  }
                />
              </Box>
            )}

            <Box
              sx={{
                padding: "24px 20px 0",
                width: "100%",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {isBorrowerPenaltyCheckPending && (
                <Typography variant="mobText3" color={COLORS.santasGrey}>
                  {t(
                    "marketDetails.lender.modals.deposit.checkingBorrowerHistory",
                  )}
                </Typography>
              )}
              {!isBorrowerPenaltyCheckPending && gate.gateActive && (
                <FormControlLabel
                  label={t(
                    borrowerPenaltyVerificationUnavailable
                      ? "marketDetails.lender.modals.deposit.gate.unavailableCheckbox"
                      : "marketDetails.lender.modals.deposit.gate.checkbox",
                  )}
                  sx={{
                    alignItems: "flex-start",
                    "& .MuiCheckbox-root": { marginTop: "1px" },
                  }}
                  control={
                    <ExtendedCheckbox
                      sx={{
                        "& ::before": {
                          transform: "translate(-3px, -3px) scale(0.75)",
                        },
                      }}
                      onChange={(event) =>
                        gate.setAcknowledged(event.target.checked)
                      }
                      checked={gate.acknowledged}
                    />
                  }
                />
              )}
              {!isBorrowerPenaltyCheckPending && !gate.gateActive && (
                <>
                  {modal.gettingValueStep && (
                    <>
                      <Typography variant="mobText2">
                        {t("marketDetails.lender.chooseDepositAmount")}
                      </Typography>

                      {minimumDeposit && (
                        <Typography
                          color={COLORS.santasGrey}
                          variant="mobText3"
                        >
                          {t("common.labels.minimumDeposit")}{" "}
                          <Typography
                            variant="mobText3"
                            color={COLORS.ultramarineBlue}
                          >
                            {formatTokenWithCommas(minimumDeposit, {
                              withSymbol: true,
                            })}
                          </Typography>
                        </Typography>
                      )}

                      <Typography color={COLORS.santasGrey} variant="mobText3">
                        {t("marketDetails.lender.transactions.deposit.title")}{" "}
                        <Typography
                          variant="mobText3"
                          color={COLORS.ultramarineBlue}
                        >
                          {formatTokenWithCommas(marketAccount.maximumDeposit, {
                            withSymbol: true,
                          })}
                        </Typography>
                      </Typography>

                      <NumberTextField
                        label={formatTokenWithCommas(
                          marketAccount.maximumDeposit,
                        )}
                        size="medium"
                        style={{
                          width: "100%",
                          marginTop: "12px",
                          marginBottom: "24px",
                        }}
                        value={amount}
                        onChange={handleAmountChange}
                        endAdornment={
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            {showMaxButton && (
                              <TextfieldButton
                                buttonText={t("common.buttons.max")}
                                onClick={handleClickMaxAmount}
                                disabled={isApproving}
                              />
                            )}
                            <TextfieldChip
                              text={market.underlyingToken.symbol}
                              size="small"
                            />
                          </Box>
                        }
                        disabled={isApproving}
                        error={
                          !!depositError &&
                          (depositStep !== "InsufficientBalance" ||
                            isAllowanceSufficient)
                        }
                        helperText={depositError}
                      />
                    </>
                  )}

                  {showForm && !gate.gateActive && (
                    <BorrowerIdentityDisclosure
                      legalName={borrowerLegalName}
                      alias={displayedBorrowerAlias}
                    />
                  )}

                  <Divider
                    sx={{
                      borderColor: COLORS.whiteLilac,
                    }}
                  />

                  <EarningsProjection
                    depositAmount={depositTokenAmount}
                    annualInterestBips={projectionAprBips}
                    underlyingToken={market.underlyingToken}
                    isVariableApr={isRevolving}
                  />

                  <Box
                    sx={{
                      marginTop: "12px",
                      marginBottom: "12px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "4px",
                    }}
                  >
                    {isFixedTerm && (
                      <DepositAlert
                        text={
                          <Typography variant="mobText3">
                            <Trans
                              i18nKey="marketDetails.lender.modals.deposit.fixedTermLock"
                              values={{
                                maturity: formatUtcMaturity(
                                  fixedTermMaturity || 0,
                                ),
                              }}
                              components={{
                                1: (
                                  <span
                                    style={{ textDecoration: "underline" }}
                                  />
                                ),
                              }}
                            />{" "}
                          </Typography>
                        }
                        icon={
                          <SvgIcon
                            sx={{
                              fontSize: "16px",
                              "& path": { fill: COLORS.greySuit },
                              mt: "1px",
                            }}
                          >
                            <Clock />
                          </SvgIcon>
                        }
                      />
                    )}

                    {isFixedTerm && earlyTermination && (
                      <DepositAlert
                        text={
                          <Typography variant="mobText3">
                            {t(
                              "marketDetails.lender.marketCanRepaidEarlyClose",
                            )}
                          </Typography>
                        }
                        icon={
                          <SvgIcon
                            sx={{
                              fontSize: "16px",
                              "& path": { fill: COLORS.white },
                              mt: "1px",
                            }}
                          >
                            <Alert />
                          </SvgIcon>
                        }
                      />
                    )}

                    {isFixedTerm && earlyMaturity && (
                      <DepositAlert
                        text={
                          <Typography variant="mobText3">
                            {t(
                              "marketDetails.lender.marketSDurationCanShorten",
                            )}
                          </Typography>
                        }
                        icon={
                          <SvgIcon
                            sx={{
                              fontSize: "16px",
                              "& path": { fill: COLORS.white },
                              mt: "1px",
                            }}
                          >
                            <Alert />
                          </SvgIcon>
                        }
                      />
                    )}

                    <PeriodicWithdrawalWindowNotice
                      market={market}
                      variant="deposit"
                    />

                    {mustResetAllowance && (
                      <DepositAlert
                        text={
                          <Typography variant="mobText3">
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
                        }
                        icon={
                          <SvgIcon
                            sx={{
                              fontSize: "16px",
                              "& path": { fill: COLORS.white },
                              mt: "1px",
                            }}
                          >
                            <Alert />
                          </SvgIcon>
                        }
                      />
                    )}
                  </Box>
                </>
              )}
            </Box>
          </Box>

          {txHash !== "" && showForm && (
            <LinkGroup
              type="etherscan"
              linkValue={getTxUrl(txHash as string)}
              groupSX={{ padding: "8px", marginBottom: "8px" }}
            />
          )}

          <Box sx={{ flexShrink: 0, pt: "8px" }}>
            {gate.gateActive && !isBorrowerPenaltyCheckPending && (
              <TxModalFooter
                mainBtnText={t(
                  borrowerPenaltyVerificationUnavailable
                    ? "marketDetails.lender.modals.deposit.gate.unavailableButton"
                    : "marketDetails.lender.modals.deposit.gate.button",
                )}
                mainBtnOnClick={gate.accept}
                disableMainBtn={!gate.acknowledged}
                hideButtons={!showForm}
              />
            )}
            {!gate.gateActive && !isBorrowerPenaltyCheckPending && (
              <TxModalFooter
                mainBtnText={t(
                  "marketDetails.lender.transactions.deposit.button",
                )}
                secondBtnText={
                  // eslint-disable-next-line no-nested-ternary
                  isConnectedToSafe
                    ? undefined
                    : isApprovedButton
                      ? t("common.buttons.approved")
                      : t("common.buttons.approve")
                }
                secondBtnIcon={isApprovedButton && !isConnectedToSafe}
                mainBtnOnClick={handleDeposit}
                secondBtnOnClick={handleApprove}
                disableMainBtn={disableDeposit}
                disableSecondBtn={disableApprove}
                secondBtnLoading={isApproving}
                hideButtons={!showForm}
              />
            )}
          </Box>
        </Box>

        <TxStatusSheet
          open={isDepositing || showErrorPopup || showSuccessPopup}
        >
          {txView === "loading" && (
            <TxStatusPanel status="loading" txHash={txHash} />
          )}
          {txView === "error" && (
            <TxStatusPanel
              status="error"
              subtitle={transactionErrorMessage}
              onAction={handleTryAgain}
              onClose={() => {
                setShowErrorPopup(false)
                resetDeposit()
                modal.handleCloseModal()
                if (setIsMobileOpen) setIsMobileOpen(false)
              }}
              txHash={txHash}
            />
          )}
          {txView === "success" && (
            <TxStatusPanel
              status="success"
              onClose={() => {
                setShowSuccessPopup(false)
                resetDeposit()
                modal.handleCloseModal()
                if (setIsMobileOpen) setIsMobileOpen(false)
              }}
              txHash={txHash}
            />
          )}
        </TxStatusSheet>
      </>
    )

  if (!isMobile)
    return (
      <>
        {touActionBlocked ||
        networkActionBlocked ||
        agreementGate.state !== "satisfied" ||
        marketAccount.maximumDeposit.eq(0) ||
        underlyingBalanceIsZero ? (
          <Tooltip title={actionTooltip} placement="right">
            <Box sx={{ display: "flex" }}>
              <Button
                onClick={handleOpenDepositModal}
                variant="contained"
                size="large"
                sx={{ width: "152px" }}
                disabled={
                  (touActionBlocked && !touRetryAvailable) ||
                  networkActionBlocked ||
                  accountActionBlocked ||
                  agreementGate.state === "requires-borrower-mla-selection" ||
                  agreementGate.state === "requires-mla-signature" ||
                  isBorrowerPenaltyCheckPending ||
                  isDepositing ||
                  isApproving ||
                  depositsBlocked ||
                  marketActionsManuallyDisabled ||
                  marketAccount.maximumDeposit.eq(0) ||
                  underlyingBalanceIsZero
                }
              >
                {isBorrowerPenaltyCheckPending
                  ? "Checking..."
                  : t("marketDetails.lender.transactions.deposit.button")}
              </Button>
            </Box>
          </Tooltip>
        ) : (
          <Button
            onClick={handleOpenDepositModal}
            variant="contained"
            size="large"
            sx={{ width: "152px" }}
            disabled={
              isBorrowerPenaltyCheckPending ||
              isDepositing ||
              isApproving ||
              depositsBlocked ||
              marketActionsManuallyDisabled ||
              networkActionBlocked ||
              accountActionBlocked ||
              marketAccount.maximumDeposit.eq(0) ||
              underlyingBalanceIsZero
            }
          >
            {isBorrowerPenaltyCheckPending
              ? "Checking..."
              : t("marketDetails.lender.transactions.deposit.button")}
          </Button>
        )}

        <Dialog
          open={modal.isModalOpen}
          onClose={isDepositing ? undefined : modal.handleCloseModal}
          maxWidth={false}
          PaperProps={{
            sx: {
              minWidth: "654px !important",
              width: "654px",
              maxWidth: "654px",
              maxHeight: "calc(100dvh - 64px)",
              boxSizing: "border-box",
              border: "none",
              borderRadius: "20px",
              margin: 0,
              padding: 0,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            },
          }}
        >
          {showForm && (
            <Box
              ref={setFormNode}
              sx={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                minHeight: 0,
              }}
            >
              <Box
                flexShrink={0}
                paddingTop="14px"
                sx={{
                  "& .MuiDivider-root": {
                    margin: "12px 0 8px",
                  },
                }}
              >
                <TxModalHeader
                  title={t("marketDetails.lender.modals.deposit.title")}
                  arrowOnClick={
                    modal.hideArrowButton || !showForm
                      ? null
                      : modal.handleClickBack
                  }
                  crossOnClick={
                    modal.hideCrossButton ? null : modal.handleCloseModal
                  }
                />
              </Box>

              <Box
                sx={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: "auto",
                  overflowX: "hidden",
                }}
              >
                {showBorrowerPenaltyNotice && (
                  <Box mb="24px">
                    <BorrowerPenaltyWarning
                      variant="modal"
                      borrowerHasDefault={
                        effectiveBorrowerPenaltyWarningState === "default"
                      }
                      verificationUnavailable={
                        borrowerPenaltyVerificationUnavailable
                      }
                    />
                  </Box>
                )}

                {gate.gateActive ? (
                  <Box
                    width="100%"
                    padding="0 24px"
                    display="flex"
                    flexDirection="column"
                    gap="10px"
                  >
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <Typography variant="text1">
                        {t("marketDetails.lender.modals.deposit.gate.heading")}
                      </Typography>

                      <TooltipButton
                        value={t(
                          borrowerPenaltyVerificationUnavailable
                            ? "marketDetails.lender.modals.deposit.gate.unavailableTooltip"
                            : "marketDetails.lender.modals.deposit.gate.tooltip",
                        )}
                      />
                    </Box>

                    <FormControlLabel
                      label={t(
                        borrowerPenaltyVerificationUnavailable
                          ? "marketDetails.lender.modals.deposit.gate.unavailableCheckbox"
                          : "marketDetails.lender.modals.deposit.gate.checkbox",
                      )}
                      sx={{ marginBottom: "30px" }}
                      control={
                        <ExtendedCheckbox
                          sx={{
                            "& ::before": {
                              transform: "translate(-3px, -3px) scale(0.75)",
                            },
                          }}
                          onChange={(event) =>
                            gate.setAcknowledged(event.target.checked)
                          }
                          checked={gate.acknowledged}
                        />
                      }
                    />
                  </Box>
                ) : (
                  <>
                    {modal.gettingValueStep && (
                      <Box
                        width="100%"
                        padding="0 24px"
                        marginTop={showBorrowerPenaltyNotice ? 0 : "12px"}
                        display="flex"
                        flexDirection="column"
                      >
                        <Typography variant="text1" sx={{ mb: "6px" }}>
                          {t("marketDetails.lender.chooseDepositAmount")}
                        </Typography>

                        {minimumDeposit && (
                          <Typography
                            sx={{ mb: "4px" }}
                            color={COLORS.santasGrey}
                            variant="text3"
                            lineHeight="24px"
                          >
                            {t("common.labels.minimumDeposit")}{" "}
                            <Typography
                              variant="text3"
                              lineHeight="24px"
                              color={COLORS.ultramarineBlue}
                            >
                              {formatTokenWithCommas(minimumDeposit, {
                                withSymbol: true,
                              })}
                            </Typography>
                          </Typography>
                        )}

                        <Typography
                          color={COLORS.santasGrey}
                          variant="text3"
                          lineHeight="24px"
                        >
                          {t("marketDetails.lender.transactions.deposit.title")}{" "}
                          <Typography
                            variant="text3"
                            lineHeight="24px"
                            color={COLORS.ultramarineBlue}
                          >
                            {formatTokenWithCommas(
                              marketAccount.maximumDeposit,
                              {
                                withSymbol: true,
                              },
                            )}
                          </Typography>
                        </Typography>

                        {isRevolving &&
                          projectedDepositApr &&
                          depositTokenAmount.gt(0) && (
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "baseline",
                                gap: "6px",
                                marginTop: "6px",
                              }}
                            >
                              <Typography
                                variant="text3"
                                sx={{
                                  color: COLORS.blackRock,
                                  opacity: 0.8,
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {t(
                                  "marketDetails.lender.modals.deposit.aprAfterDepositing",
                                  {
                                    amount:
                                      formatTokenWithCommas(depositTokenAmount),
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
                                  projectedDepositApr.currentAprBips,
                                )}% → ${formatBps(
                                  projectedDepositApr.projectedAprBips,
                                )}%`}
                              </Typography>
                            </Box>
                          )}

                        <NumberTextField
                          label={formatTokenWithCommas(
                            marketAccount.maximumDeposit,
                          )}
                          size="medium"
                          style={{
                            width: "100%",
                            marginTop: "14px",
                            marginBottom: "28px",
                          }}
                          sx={{
                            "& .MuiInputBase-root": {
                              backgroundColor: COLORS.white,
                              border: `1px solid ${COLORS.greySuit}`,
                              borderRadius: "10px",
                              "&:hover": {
                                backgroundColor: COLORS.white,
                                borderColor: COLORS.santasGrey,
                              },
                              "&.Mui-focused": {
                                backgroundColor: COLORS.white,
                                borderColor: COLORS.santasGrey,
                              },
                              "&.Mui-error": {
                                borderColor: COLORS.wildWatermelon,
                              },
                            },
                          }}
                          value={amount}
                          onChange={handleAmountChange}
                          endAdornment={
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: "4px",
                              }}
                            >
                              {showMaxButton && (
                                <TextfieldButton
                                  buttonText={t("common.buttons.max")}
                                  onClick={handleClickMaxAmount}
                                  disabled={isApproving}
                                />
                              )}
                              <TextfieldChip
                                text={market.underlyingToken.symbol}
                                size="small"
                              />
                            </Box>
                          }
                          disabled={isApproving}
                          error={
                            !!depositError &&
                            (depositStep !== "InsufficientBalance" ||
                              isAllowanceSufficient)
                          }
                          helperText={depositError}
                        />

                        {borrowerLegalName && (
                          <BorrowerIdentityDisclosure
                            legalName={borrowerLegalName}
                            alias={displayedBorrowerAlias}
                          />
                        )}

                        <Divider
                          sx={{
                            borderColor: COLORS.whiteLilac,
                          }}
                        />

                        <EarningsProjection
                          depositAmount={depositTokenAmount}
                          annualInterestBips={projectionAprBips}
                          underlyingToken={market.underlyingToken}
                          isVariableApr={isRevolving}
                        />
                      </Box>
                    )}

                    <Box
                      sx={{
                        marginTop: "16px",
                        paddingX: "24px",
                        paddingBottom: "12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                      }}
                    >
                      {isFixedTerm && (
                        <DepositAlert
                          text={
                            <Typography variant="mobText3">
                              <Trans
                                i18nKey="marketDetails.lender.modals.deposit.fixedTermLock"
                                values={{
                                  maturity: formatUtcMaturity(
                                    fixedTermMaturity || 0,
                                  ),
                                }}
                                components={{
                                  1: (
                                    <span
                                      style={{ textDecoration: "underline" }}
                                    />
                                  ),
                                }}
                              />{" "}
                            </Typography>
                          }
                          icon={
                            <SvgIcon
                              sx={{
                                fontSize: "16px",
                                "& path": { fill: COLORS.greySuit },
                                mt: "1px",
                              }}
                            >
                              <Clock />
                            </SvgIcon>
                          }
                        />
                      )}

                      {isFixedTerm && earlyTermination && (
                        <DepositAlert
                          text={
                            <Typography variant="mobText3">
                              {t(
                                "marketDetails.lender.marketCanRepaidEarlyClose",
                              )}
                            </Typography>
                          }
                          icon={
                            <SvgIcon
                              sx={{
                                fontSize: "16px",
                                "& path": { fill: COLORS.white },
                                mt: "1px",
                              }}
                            >
                              <Alert />
                            </SvgIcon>
                          }
                        />
                      )}

                      {isFixedTerm && earlyMaturity && (
                        <DepositAlert
                          text={
                            <Typography variant="mobText3">
                              {t(
                                "marketDetails.lender.marketSDurationCanShorten",
                              )}
                            </Typography>
                          }
                          icon={
                            <SvgIcon
                              sx={{
                                fontSize: "16px",
                                "& path": { fill: COLORS.white },
                                mt: "1px",
                              }}
                            >
                              <Alert />
                            </SvgIcon>
                          }
                        />
                      )}

                      <PeriodicWithdrawalWindowNotice
                        market={market}
                        variant="deposit"
                      />

                      {mustResetAllowance && (
                        <DepositAlert
                          text={
                            <Typography variant="mobText3">
                              {t("modals.shared.allowanceReset.existing", {
                                amount: market.underlyingToken
                                  .getAmount(marketAccount.underlyingApproval)
                                  .format(
                                    market.underlyingToken.decimals,
                                    true,
                                  ),
                              })}
                              <br />
                              {t("modals.shared.allowanceReset.mustReset", {
                                token: market.underlyingToken.symbol,
                              })}
                              <br />
                              {t(
                                "common.labels.willPromptedExecuteTwoApproval",
                              )}
                            </Typography>
                          }
                          icon={
                            <SvgIcon
                              sx={{
                                fontSize: "16px",
                                "& path": { fill: COLORS.white },
                                mt: "1px",
                              }}
                            >
                              <Alert />
                            </SvgIcon>
                          }
                        />
                      )}
                    </Box>
                  </>
                )}
              </Box>

              <Box
                sx={{
                  flexShrink: 0,
                  padding: "12px 0 24px",
                  backgroundColor: COLORS.white,
                }}
              >
                <Box sx={{ height: "44px" }}>
                  {txHash !== "" && (
                    <LinkGroup
                      type="etherscan"
                      linkValue={getTxUrl(txHash as string)}
                      groupSX={{ padding: "8px", marginBottom: "8px" }}
                    />
                  )}
                </Box>

                {gate.gateActive ? (
                  <TxModalFooter
                    mainBtnText={t(
                      borrowerPenaltyVerificationUnavailable
                        ? "marketDetails.lender.modals.deposit.gate.unavailableButton"
                        : "marketDetails.lender.modals.deposit.gate.button",
                    )}
                    mainBtnOnClick={gate.accept}
                    disableMainBtn={!gate.acknowledged}
                    hideButtons={!showForm}
                  />
                ) : (
                  <TxModalFooter
                    mainBtnText={t(
                      "marketDetails.lender.transactions.deposit.button",
                    )}
                    secondBtnText={
                      // eslint-disable-next-line no-nested-ternary
                      isConnectedToSafe
                        ? undefined
                        : isApprovedButton
                          ? t("common.buttons.approved")
                          : t("common.buttons.approve")
                    }
                    secondBtnIcon={isApprovedButton && !isConnectedToSafe}
                    mainBtnOnClick={handleDeposit}
                    secondBtnOnClick={handleApprove}
                    disableMainBtn={disableDeposit}
                    disableSecondBtn={disableApprove}
                    secondBtnLoading={isApproving}
                    hideButtons={!showForm}
                  />
                )}
              </Box>
            </Box>
          )}

          {!showForm && (
            <Box
              sx={{
                height: formHeight,
                minHeight: "353px",
                boxSizing: "border-box",
                padding: "24px 0",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {txView === "loading" && (
                <TxStatusPanel status="loading" txHash={txHash} />
              )}
              {txView === "error" && (
                <TxStatusPanel
                  status="error"
                  subtitle={transactionErrorMessage}
                  onAction={handleTryAgain}
                  onClose={() => {
                    setShowErrorPopup(false)
                    resetDeposit()
                    modal.handleCloseModal()
                  }}
                  txHash={txHash}
                />
              )}
              {txView === "success" && (
                <TxStatusPanel
                  status="success"
                  onClose={modal.handleCloseModal}
                  txHash={txHash}
                />
              )}
            </Box>
          )}
        </Dialog>
        <NonMlaAcknowledgementModal
          open={isNonMlaAcknowledgementOpen}
          marketAddress={market.address}
          marketName={market.name}
          borrowerAddress={market.borrower}
          chainId={market.chainId}
          onClose={() => {
            setIsNonMlaAcknowledgementOpen(false)
            setDepositOpenRequested(false)
          }}
          onAcknowledged={() => {
            setIsNonMlaAcknowledgementOpen(false)
            awaitingAcknowledgementRefresh.current = true
            setDepositOpenRequested(true)
          }}
        />
      </>
    )

  return null
}

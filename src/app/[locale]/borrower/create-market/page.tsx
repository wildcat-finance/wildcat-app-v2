"use client"

import { randomBytes } from "crypto"

import { useCallback, useEffect, useMemo, useState } from "react"

import { Box, Button, Dialog, IconButton, Typography } from "@mui/material"
import SvgIcon from "@mui/material/SvgIcon"
import {
  DepositAccess,
  HooksKind,
  type HooksTemplate,
  SupportedChainId,
  Token,
  TransferAccess,
  WithdrawalAccess,
} from "@wildcatfi/wildcat-sdk"
import { useRouter } from "next/navigation"
import { FieldErrors } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { useAccount } from "wagmi"

import {
  GlossaryColumn,
  PageContainer,
  StepContainer,
  StepHeader,
  StepHeaderBar,
} from "@/app/[locale]/borrower/create-market/style"
import { useGetBorrowerProfile } from "@/app/[locale]/borrower/profile/hooks/useGetBorrowerProfile"
import { BorrowerProfile } from "@/app/api/profiles/interface"
import CircledCheckBlue from "@/assets/icons/circledCheckBlue_icon.svg"
import CircledCrossRed from "@/assets/icons/circledCrossRed_icon.svg"
import Cross from "@/assets/icons/cross_icon.svg"
import Docs from "@/assets/icons/docs_icon.svg"
import { Loader } from "@/components/Loader"
import { toastError } from "@/components/Toasts"
import { getMaxFixedTermDays } from "@/config/market-duration"
import { DECLINE_MLA_ASSIGNMENT_MESSAGE } from "@/config/mla-rejection"
import { NETWORKS_BY_ID } from "@/config/network"
import { useEthersSigner } from "@/hooks/useEthersSigner"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { formatDate } from "@/lib/mlaFormatters"
import { ROUTES } from "@/routes"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import {
  CreateMarketSteps,
  setInitialCreateState,
  setCreatingStep,
} from "@/store/slices/createMarketSidebarSlice/createMarketSidebarSlice"
import {
  CreateMarketAssetSnapshot,
  CreateMarketSigningDraft,
  getCreateMarketDeploymentIdentity,
  getCreateMarketSigningDraftScope,
  hasCommittedCreateMarketDeployment,
  isCommittedCreateMarketDraftCompatible,
  isCreateMarketDraftCompatible,
  isCreateMarketSigningDraftExpired,
  markCreateMarketDraftDeployed,
  removeCreateMarketSigningDraft,
  saveCreateMarketSigningDraft,
} from "@/store/slices/createMarketSigningDraftsSlice/createMarketSigningDraftsSlice"
import { removePendingSafeMessage } from "@/store/slices/pendingSafeMessagesSlice/pendingSafeMessagesSlice"
import { COLORS } from "@/theme/colors"
import {
  canDismissCreateMarketDeployDialog,
  getCreateMarketDeployRouting,
  getCreateMarketRoleProviderInputs,
  hasCreateMarketDeploymentTarget,
} from "@/utils/createMarketDeploy"

import { BasicSetupForm } from "./components/Forms/BasicSetupForn"
import { LenderRestrictionsForm } from "./components/Forms/LenderRestrictionsForm"
import { MarketPolicyForm } from "./components/Forms/MarketPolicyForm"
import { MlaForm } from "./components/Forms/MLAForm"
import { WrapperForm } from "./components/Forms/WrapperForm"
import { GlossarySidebar } from "./components/GlossarySidebar"
import { StepCounterTitle } from "./components/StepCounterTitle"
import { useTokensList } from "./components/UnderlyingAssetSelect/hooks/useTokensList"
import {
  FinalDialogContainer,
  DeployButtonContainer,
  DeployCloseButtonIcon,
  DeployContentContainer,
  DeployHeaderContainer,
  DeployMainContainer,
  DeploySubtitle,
  DeployTypoBox,
} from "./deploy-style"
import { getCreateMarketFlowVariant } from "./flow-variants"
import {
  CompleteDeployedV2MarketParams,
  DeployNewV2MarketParams,
  useDeployV2Market,
} from "./hooks/useDeployV2Market"
import { useNewMarketForm } from "./hooks/useNewMarketForm"
import { useNewMarketHooksData } from "./hooks/useNewMarketHooksData"
import { useTokenMetadata } from "./hooks/useTokenMetadata"
import { getMarketDurationsInSeconds } from "./utils/units"
import {
  getCreateMarketFormFingerprint,
  getCreateMarketSignatureFingerprint,
} from "./validation/deployFingerprint"
import {
  getRepaymentDeploymentTerms,
  getRepaymentTermIssues,
  supportsRepaymentSchedule,
} from "./validation/repaymentTerms"
import { MarketValidationSchemaType } from "./validation/validationSchema"
import { getMlaFromForm } from "../hooks/mla/usePreviewMla"
import {
  SignMlaFromFormInputs,
  useSignMla,
} from "../hooks/mla/useSignBorrowerMla"

const getNewMarketSalt = (address: string) =>
  `${address}${randomBytes(12).toString("hex")}`

const getCreateMarketSigningDraftId = (
  address: string,
  chainId: number,
  timeSigned: number,
  salt: string,
) =>
  `v2:${chainId}:${address.toLowerCase()}:${timeSigned}:${salt.toLowerCase()}`

const hasSameMlaProfile = (
  first: BorrowerProfile | undefined,
  second: BorrowerProfile | undefined,
) =>
  !!first &&
  !!second &&
  first.address.toLowerCase() === second.address.toLowerCase() &&
  first.name === second.name &&
  first.jurisdiction === second.jurisdiction &&
  first.physicalAddress === second.physicalAddress &&
  first.entityKind === second.entityKind

const getAssetSnapshot = (asset: Token): CreateMarketAssetSnapshot => ({
  chainId: asset.chainId,
  address: asset.address,
  name: asset.name,
  symbol: asset.symbol,
  decimals: asset.decimals,
  isMock: asset.isMock,
})

const DEFAULT_POLICY_OPTION = {
  id: "createNewPolicy",
  label: "Create New Policy",
  value: "createNewPolicy",
} as const

const HOOKS_KIND_LABELS: Record<HooksKind, string> = {
  [HooksKind.OpenTerm]: "Open Term",
  [HooksKind.FixedTerm]: "Fixed Term",
  [HooksKind.PeriodicTerm]: "Periodic Term",
  [HooksKind.Unknown]: "Unknown Term",
}

const FIELD_TO_STEP: Partial<
  Record<keyof MarketValidationSchemaType, CreateMarketSteps>
> = {
  policy: CreateMarketSteps.POLICY,
  policyName: CreateMarketSteps.POLICY,
  implementationType: CreateMarketSteps.POLICY,
  marketType: CreateMarketSteps.POLICY,
  accessControl: CreateMarketSteps.POLICY,
  kycPolicies: CreateMarketSteps.POLICY,
  fixedTermEndTime: CreateMarketSteps.POLICY,
  firstWithdrawalWindowStart: CreateMarketSteps.POLICY,
  periodDuration: CreateMarketSteps.POLICY,
  withdrawalWindowDuration: CreateMarketSteps.POLICY,
  marketName: CreateMarketSteps.BASIC,
  namePrefix: CreateMarketSteps.BASIC,
  symbolPrefix: CreateMarketSteps.BASIC,
  asset: CreateMarketSteps.BASIC,
  maxTotalSupply: CreateMarketSteps.FINANCIAL,
  annualInterestBips: CreateMarketSteps.FINANCIAL,
  delinquencyFeeBips: CreateMarketSteps.FINANCIAL,
  reserveRatioBips: CreateMarketSteps.FINANCIAL,
  commitmentFeePercent: CreateMarketSteps.FINANCIAL,
  minimumDeposit: CreateMarketSteps.FINANCIAL,
  delinquencyGracePeriod: CreateMarketSteps.FINANCIAL,
  withdrawalBatchDuration: CreateMarketSteps.FINANCIAL,
  scheduleRepayment: CreateMarketSteps.FINANCIAL,
  repaymentDate: CreateMarketSteps.FINANCIAL,
  repaymentPeriod: CreateMarketSteps.FINANCIAL,
  depositRequiresAccess: CreateMarketSteps.LRESTRICTIONS,
  withdrawalRequiresAccess: CreateMarketSteps.LRESTRICTIONS,
  transferRequiresAccess: CreateMarketSteps.LRESTRICTIONS,
  disableTransfers: CreateMarketSteps.LRESTRICTIONS,
  deployWrapper: CreateMarketSteps.WRAPPER,
  mla: CreateMarketSteps.MLA,
}

export default function CreateMarketPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const dispatch = useAppDispatch()
  const { address } = useAccount()
  const signer = useEthersSigner()
  const { data: borrowerProfile, refetch: refetchBorrowerProfile } =
    useGetBorrowerProfile(address)
  const { touGateState, isAgreementFetching, refetchAgreementStatus } =
    useNetworkGate({ agreementParty: "Borrower" })
  const { chainId: targetChainId } = useAppSelector(
    (state) => state.selectedNetwork,
  )
  const signingDraftScope = address
    ? getCreateMarketSigningDraftScope(address, targetChainId)
    : undefined
  const {
    signingDraft,
    signingDraftIdKey,
    signingDraftsRehydrated,
    pendingSafeMessages,
    pendingSafeMessagesRehydrated,
  } = useAppSelector((state) => ({
    signingDraft: signingDraftScope
      ? state.createMarketSigningDrafts.records[signingDraftScope]
      : undefined,
    signingDraftIdKey: Object.values(state.createMarketSigningDrafts.records)
      .map(({ id }) => id)
      .sort()
      .join("|"),
    signingDraftsRehydrated:
      // eslint-disable-next-line no-underscore-dangle
      state.createMarketSigningDrafts._persist?.rehydrated ?? false,
    pendingSafeMessages: state.pendingSafeMessages.records,
    pendingSafeMessagesRehydrated:
      // eslint-disable-next-line no-underscore-dangle
      state.pendingSafeMessages._persist?.rehydrated ?? false,
  }))

  const currentStep = useAppSelector(
    (state) => state.createMarketSidebar.currentStep,
  )
  const steps = useAppSelector((state) => state.createMarketSidebar.steps)
  const currentNumber = steps.find((step) => step.step === currentStep)?.number
  const currentTitle = steps.find((step) => step.step === currentStep)?.title

  const [selectedHooksTemplate, setSelectedHooksTemplate] =
    useState<HooksTemplate>()
  const maxFixedTermDays = getMaxFixedTermDays(
    targetChainId,
    selectedHooksTemplate?.hooksTemplate,
  )
  const newMarketForm = useNewMarketForm(maxFixedTermDays)
  const implementationTypeWatch = newMarketForm.watch("implementationType")
  const flowVariant = getCreateMarketFlowVariant(implementationTypeWatch)
  const marketTypeWatch = newMarketForm.watch("marketType")
  const glossaryItems = flowVariant.getGlossaryItems(
    currentStep,
    t,
    marketTypeWatch,
  )

  const {
    selectedHooksInstance,
    hooksInstances,
    hooksTemplates,
    isFetched: hooksDataFetched,
  } = useNewMarketHooksData(newMarketForm, {
    setSelectedHooksTemplate,
    preserveUnavailablePolicy: hasCommittedCreateMarketDeployment(signingDraft),
  })

  const {
    deployNewMarket,
    deployedMarketAddress,
    kycAuthorized,
    kycStep,
    retryKyc,
    resumeSafeDeployment,
    completeDeployedMarket,
    isDeploying,
    isSuccess,
    isError,
    deployError,
  } = useDeployV2Market()
  const canDismissFinalDialog = canDismissCreateMarketDeployDialog({
    isDeploying,
    isSuccess,
  })

  const [finalOpen, setFinalOpen] = useState<boolean>(false)
  const [hoveredGlossaryId, setHoveredGlossaryId] = useState<string | null>(
    null,
  )
  useEffect(() => {
    setHoveredGlossaryId(null)
  }, [currentStep])
  const [activeDraftId, setActiveDraftId] = useState<string>()
  const [draftToResumeId, setDraftToResumeId] = useState<string>()
  const [signatureRequested, setSignatureRequested] = useState(false)
  const [isValidatingSignature, setIsValidatingSignature] = useState(false)
  const [signedFormFingerprint, setSignedFormFingerprint] = useState<string>()

  const [timeSigned, setTimeSigned] = useState(0)
  const [salt, setSalt] = useState<string>("")
  useEffect(() => {
    setTimeSigned(Date.now())
    setSalt(address ? getNewMarketSalt(address) : "")
    setActiveDraftId(undefined)
    setDraftToResumeId(undefined)
    setSignatureRequested(false)
    setSignedFormFingerprint(undefined)
  }, [address, targetChainId])

  const paramsChangedSinceSigning =
    !!signedFormFingerprint &&
    signedFormFingerprint !==
      getCreateMarketSignatureFingerprint(newMarketForm.watch())

  const {
    data: mlaSignature,
    mutate: signMla,
    isPending: isSigning,
    reset: resetMlaSignature,
    marketAddress,
    isSafeSigning,
    completeSafeMessage,
  } = useSignMla(salt, implementationTypeWatch)
  const committedSigningDraft = hasCommittedCreateMarketDeployment(signingDraft)
    ? signingDraft
    : undefined
  const canCompleteDeployedMarket = !!committedSigningDraft?.deployedMarket
  const effectiveMarketAddress =
    committedSigningDraft?.deploymentIdentity.predictedMarket ?? marketAddress

  const handleClickClose = () => {
    setFinalOpen(false)
  }

  const policyOptions = useMemo(
    () => [
      DEFAULT_POLICY_OPTION,
      ...(hooksInstances?.map((instance) => ({
        id: instance.address,
        label: instance.name || "Unnamed Policy",
        badge: HOOKS_KIND_LABELS[instance.kind],
        value: instance.address,
      })) ?? []),
    ],
    [hooksInstances],
  )

  const assetWatch = newMarketForm.watch("asset")
  const { data: assetData } = useTokenMetadata({
    address: assetWatch?.toLowerCase(),
  })

  const { handleChange, handleSelect, query, setQuery, isLoading, tokens } =
    useTokensList()

  const [tokenAsset, setTokenAsset] = useState<Token | undefined>()

  useEffect(() => {
    setTokenAsset(assetData)
  }, [assetData])

  useEffect(() => {
    if (!signingDraftsRehydrated || !pendingSafeMessagesRehydrated) return

    const validDraftIds = new Set(
      signingDraftIdKey ? signingDraftIdKey.split("|") : [],
    )
    Object.values(pendingSafeMessages)
      .filter(
        (record) =>
          record.flow === "borrower-market-mla" &&
          (record.context?.draftVersion !== 2 ||
            typeof record.context?.draftId !== "string" ||
            !validDraftIds.has(record.context.draftId)),
      )
      .forEach((record) => dispatch(removePendingSafeMessage(record.id)))
  }, [
    dispatch,
    pendingSafeMessages,
    pendingSafeMessagesRehydrated,
    signingDraftIdKey,
    signingDraftsRehydrated,
  ])

  const getPendingMessageForDraft = useCallback(
    (draftId: string) =>
      Object.values(pendingSafeMessages)
        .filter(
          (record) =>
            record.flow === "borrower-market-mla" &&
            record.context?.draftVersion === 2 &&
            record.context.draftId === draftId,
        )
        .sort((a, b) => b.createdAt - a.createdAt)[0],
    [pendingSafeMessages],
  )

  const removePendingMessagesForDraft = useCallback(
    (draftId: string | undefined) => {
      if (!draftId) return
      Object.values(pendingSafeMessages)
        .filter(
          (record) =>
            record.flow === "borrower-market-mla" &&
            record.context?.draftId === draftId,
        )
        .forEach((record) => dispatch(removePendingSafeMessage(record.id)))
    },
    [dispatch, pendingSafeMessages],
  )

  const removeDraftRecords = useCallback(
    (draftId: string | undefined) => {
      if (!address || !draftId) return
      dispatch(
        removeCreateMarketSigningDraft({
          address,
          chainId: targetChainId,
          id: draftId,
        }),
      )
      removePendingMessagesForDraft(draftId)
    },
    [address, dispatch, removePendingMessagesForDraft, targetChainId],
  )

  const startFreshSigningContext = useCallback(() => {
    resetMlaSignature()
    setSignatureRequested(false)
    setSignedFormFingerprint(undefined)
    setActiveDraftId(undefined)
    setDraftToResumeId(undefined)
    setTimeSigned(Date.now())
    setSalt(address ? getNewMarketSalt(address) : "")
  }, [address, resetMlaSignature])

  const restartCommittedSigningContext = useCallback(
    (
      draft: CreateMarketSigningDraft,
      refreshedBorrowerProfile: BorrowerProfile = draft.borrowerProfile,
    ) => {
      if (!address || !hasCommittedCreateMarketDeployment(draft)) return false

      const nextTimeSigned = Math.max(Date.now(), draft.timeSigned + 1)
      const nextDraftId = getCreateMarketSigningDraftId(
        address,
        targetChainId,
        nextTimeSigned,
        draft.salt,
      )

      removePendingMessagesForDraft(draft.id)
      dispatch(
        saveCreateMarketSigningDraft({
          ...draft,
          id: nextDraftId,
          timeSigned: nextTimeSigned,
          borrowerProfile: refreshedBorrowerProfile,
          createdAt: Date.now(),
        }),
      )
      resetMlaSignature()
      setSignatureRequested(false)
      setSignedFormFingerprint(undefined)
      setActiveDraftId(nextDraftId)
      setDraftToResumeId(undefined)
      setTimeSigned(nextTimeSigned)
      setSalt(draft.salt)
      newMarketForm.reset(draft.formValues)
      dispatch(setCreatingStep(CreateMarketSteps.CONFIRM))
      return true
    },
    [
      address,
      dispatch,
      newMarketForm,
      removePendingMessagesForDraft,
      resetMlaSignature,
      targetChainId,
    ],
  )

  const getCurrentMlaBorrowerProfile = useCallback(
    async (draft: CreateMarketSigningDraft) => {
      if (draft.formValues.mla === "noMLA") return draft.borrowerProfile

      const profileResult = await refetchBorrowerProfile()
      if (profileResult.error || !profileResult.data) {
        toastError(t("borrower.createMarket.toasts.profileRefreshFailed"))
        return undefined
      }
      return profileResult.data
    },
    [refetchBorrowerProfile],
  )

  const handleDiscardSignature = useCallback(
    (refreshedBorrowerProfile?: BorrowerProfile) => {
      const committedDraft =
        signingDraft &&
        signingDraft.id === activeDraftId &&
        hasCommittedCreateMarketDeployment(signingDraft)
          ? signingDraft
          : undefined
      if (committedDraft) {
        restartCommittedSigningContext(
          committedDraft,
          refreshedBorrowerProfile ?? committedDraft.borrowerProfile,
        )
        return false
      }

      removeDraftRecords(activeDraftId)
      startFreshSigningContext()
      return true
    },
    [
      activeDraftId,
      removeDraftRecords,
      restartCommittedSigningContext,
      signingDraft,
      startFreshSigningContext,
    ],
  )

  useEffect(() => {
    if (
      activeDraftId &&
      !draftToResumeId &&
      currentStep !== CreateMarketSteps.CONFIRM
    ) {
      handleDiscardSignature()
    }
  }, [activeDraftId, currentStep, draftToResumeId, handleDiscardSignature])

  const handleDiscardSavedDraft = useCallback(async () => {
    if (hasCommittedCreateMarketDeployment(signingDraft)) {
      const refreshedBorrowerProfile =
        await getCurrentMlaBorrowerProfile(signingDraft)
      if (!refreshedBorrowerProfile) return
      toastError(
        signingDraft?.deployedMarket
          ? "This market is already deployed. Complete its agreement before creating another market."
          : "This market deployment is already proposed in Safe. Complete or cancel that proposal before creating another market.",
      )
      restartCommittedSigningContext(signingDraft, refreshedBorrowerProfile)
      return
    }
    removeDraftRecords(signingDraft?.id)
    startFreshSigningContext()
    newMarketForm.reset()
    dispatch(setInitialCreateState())
  }, [
    dispatch,
    getCurrentMlaBorrowerProfile,
    newMarketForm,
    removeDraftRecords,
    restartCommittedSigningContext,
    signingDraft,
    startFreshSigningContext,
  ])

  const createTokenFromDraft = useCallback(
    (draft: CreateMarketSigningDraft) => {
      if (!signer) return undefined
      return new Token(
        draft.asset.chainId as SupportedChainId,
        draft.asset.address,
        draft.asset.name,
        draft.asset.symbol,
        draft.asset.decimals,
        draft.asset.isMock,
        signer,
      )
    },
    [signer],
  )

  const validateRepaymentTerms = useCallback(() => {
    const values = newMarketForm.getValues()
    if (!values.scheduleRepayment) return true
    const issues = getRepaymentTermIssues(
      values,
      selectedHooksInstance?.constraints,
    )
    if (!supportsRepaymentSchedule(targetChainId, values.implementationType)) {
      issues.unshift({
        path: "repaymentDate",
        message: t("borrower.createMarket.repayment.unsupported"),
      })
    }
    if (!issues.length) return true
    issues.forEach(({ path, message }) =>
      newMarketForm.setError(path, { type: "validate", message }),
    )
    toastError(issues[0].message)
    dispatch(setCreatingStep(CreateMarketSteps.FINANCIAL))
    return false
  }, [dispatch, newMarketForm, selectedHooksInstance, t, targetChainId])

  const handleSignMla = useCallback(
    (args: SignMlaFromFormInputs) => {
      const resumedDraft =
        signingDraft?.id === activeDraftId ? signingDraft : undefined
      const signingBorrowerProfile =
        resumedDraft?.borrowerProfile ?? args.borrowerProfile
      const signingAsset = resumedDraft
        ? createTokenFromDraft(resumedDraft)
        : args.asset
      const resumedCommittedDraft = hasCommittedCreateMarketDeployment(
        resumedDraft,
      )
        ? resumedDraft
        : undefined

      if (!resumedCommittedDraft && !validateRepaymentTerms()) return

      setSignatureRequested(true)
      setSignedFormFingerprint(
        getCreateMarketSignatureFingerprint(args.form.getValues()),
      )
      if (!signer || signer.chainId !== targetChainId) {
        setSignatureRequested(false)
        setSignedFormFingerprint(undefined)
        toastError(t("borrower.createMarket.toasts.wrongWalletNetwork"))
        return
      }
      if (
        !hasCreateMarketDeploymentTarget({
          hasSelectedHooksTemplate: !!selectedHooksTemplate,
          hasCommittedDeployment: !!resumedCommittedDraft,
        })
      ) {
        setSignatureRequested(false)
        setSignedFormFingerprint(undefined)
        toastError(t("borrower.createMarket.toasts.signingNotReady"))
        return
      }
      if (!isSafeSigning) {
        signMla(args)
        return
      }
      if (
        !address ||
        !signingBorrowerProfile ||
        !signingAsset ||
        !salt ||
        !timeSigned ||
        !effectiveMarketAddress ||
        (!resumedCommittedDraft && !selectedHooksTemplate)
      ) {
        setSignatureRequested(false)
        setSignedFormFingerprint(undefined)
        toastError(t("borrower.createMarket.toasts.signingNotReady"))
        return
      }

      const draftId =
        resumedDraft?.id ??
        getCreateMarketSigningDraftId(address, targetChainId, timeSigned, salt)

      if (!resumedDraft && selectedHooksTemplate) {
        const formValues = { ...args.form.getValues() }
        dispatch(
          saveCreateMarketSigningDraft({
            version: 2,
            walletKind: "Safe",
            id: draftId,
            chainId: targetChainId,
            address: address.toLowerCase(),
            salt,
            timeSigned,
            formValues,
            borrowerProfile: signingBorrowerProfile,
            asset: getAssetSnapshot(signingAsset),
            deploymentIdentity: getCreateMarketDeploymentIdentity({
              formValues,
              predictedMarket: effectiveMarketAddress,
              hooksTemplate: selectedHooksTemplate,
              hooksInstanceAddress: selectedHooksInstance?.address,
            }),
            createdAt: Date.now(),
          }),
        )
      }

      setActiveDraftId(draftId)
      const pendingMessage = getPendingMessageForDraft(draftId)
      signMla({
        ...args,
        borrowerProfile: signingBorrowerProfile,
        asset: signingAsset,
        draftId,
        resumeMessage: pendingMessage?.message,
        marketIdentity: resumedCommittedDraft
          ? {
              marketAddress:
                resumedCommittedDraft.deploymentIdentity.predictedMarket,
              hooksFactory:
                resumedCommittedDraft.deploymentIdentity.hooksFactory,
            }
          : undefined,
      })
    },
    [
      activeDraftId,
      address,
      createTokenFromDraft,
      dispatch,
      getPendingMessageForDraft,
      isSafeSigning,
      effectiveMarketAddress,
      salt,
      selectedHooksInstance?.address,
      selectedHooksTemplate,
      signMla,
      signer,
      signingDraft,
      targetChainId,
      timeSigned,
      validateRepaymentTerms,
    ],
  )

  const handleResumeSavedDraft = useCallback(async () => {
    if (!signingDraft) return
    if (!signer || signer.chainId !== targetChainId) {
      toastError(t("borrower.createMarket.toasts.draftNetworkMismatch"))
      return
    }
    let draftToResume = signingDraft
    if (!hasCommittedCreateMarketDeployment(draftToResume)) {
      try {
        const { predictedMarket } = draftToResume.deploymentIdentity
        if ((await signer.provider.getCode(predictedMarket)) !== "0x") {
          dispatch(
            markCreateMarketDraftDeployed({
              address: draftToResume.address,
              chainId: draftToResume.chainId,
              salt: draftToResume.salt,
              deployedMarket: predictedMarket,
            }),
          )
          draftToResume = {
            ...draftToResume,
            deployedMarket: predictedMarket,
          }
        }
      } catch {
        // Best-effort recovery. A normal pre-deployment resume still validates
        // the currently deployable policy below.
      }
    }
    const refreshedBorrowerProfile =
      await getCurrentMlaBorrowerProfile(draftToResume)
    if (!refreshedBorrowerProfile) return
    const borrowerProfileChanged = !hasSameMlaProfile(
      draftToResume.borrowerProfile,
      refreshedBorrowerProfile,
    )

    if (isCreateMarketSigningDraftExpired(draftToResume)) {
      toastError(t("borrower.createMarket.toasts.draftExpired"))
      if (hasCommittedCreateMarketDeployment(draftToResume)) {
        restartCommittedSigningContext(draftToResume, refreshedBorrowerProfile)
        return
      }
      removeDraftRecords(draftToResume.id)
      startFreshSigningContext()
      newMarketForm.reset(draftToResume.formValues)
      dispatch(setCreatingStep(CreateMarketSteps.CONFIRM))
      return
    }
    if (borrowerProfileChanged) {
      toastError(t("borrower.createMarket.toasts.legalDetailsChanged"))
      if (hasCommittedCreateMarketDeployment(draftToResume)) {
        restartCommittedSigningContext(draftToResume, refreshedBorrowerProfile)
        return
      }
      removeDraftRecords(draftToResume.id)
      startFreshSigningContext()
      newMarketForm.reset(draftToResume.formValues)
      dispatch(setCreatingStep(CreateMarketSteps.CONFIRM))
      return
    }

    newMarketForm.reset(draftToResume.formValues)
    setSalt(draftToResume.salt)
    setTimeSigned(draftToResume.timeSigned)
    setActiveDraftId(draftToResume.id)
    setDraftToResumeId(draftToResume.id)
    setSignatureRequested(true)
    setSignedFormFingerprint(
      getCreateMarketSignatureFingerprint(draftToResume.formValues),
    )
    dispatch(setCreatingStep(CreateMarketSteps.CONFIRM))
  }, [
    dispatch,
    getCurrentMlaBorrowerProfile,
    newMarketForm,
    removeDraftRecords,
    restartCommittedSigningContext,
    signer,
    signingDraft,
    startFreshSigningContext,
    targetChainId,
  ])

  useEffect(() => {
    if (
      !signingDraft ||
      signingDraft.id !== draftToResumeId ||
      !address ||
      !effectiveMarketAddress ||
      !assetData
    ) {
      return
    }

    const committedDraft = hasCommittedCreateMarketDeployment(signingDraft)
    let isCompatible: boolean
    if (committedDraft) {
      isCompatible = isCommittedCreateMarketDraftCompatible({
        draft: signingDraft,
        formValues: newMarketForm.getValues(),
        asset: getAssetSnapshot(assetData),
        address,
        chainId: targetChainId,
        salt,
        predictedMarket: effectiveMarketAddress,
      })
    } else {
      const storedInstance = signingDraft.deploymentIdentity.hooksInstance
        ? hooksInstances.find(
            (instance) =>
              instance.address.toLowerCase() ===
              signingDraft.deploymentIdentity.hooksInstance,
          )
        : undefined
      const storedTemplate =
        storedInstance?.hooksTemplate ??
        hooksTemplates.find(
          (template) =>
            template.hooksFactory.toLowerCase() ===
              signingDraft.deploymentIdentity.hooksFactory &&
            template.hooksTemplate.toLowerCase() ===
              signingDraft.deploymentIdentity.hooksTemplate &&
            template.kind === signingDraft.deploymentIdentity.hooksKind,
        )
      if (!storedTemplate) {
        if (!hooksDataFetched) return
        setDraftToResumeId(undefined)
        setSignatureRequested(false)
        setSignedFormFingerprint(undefined)
        toastError(t("borrower.createMarket.toasts.policyUnavailable"))
        removeDraftRecords(signingDraft.id)
        startFreshSigningContext()
        return
      }
      isCompatible = isCreateMarketDraftCompatible({
        draft: signingDraft,
        formValues: newMarketForm.getValues(),
        asset: getAssetSnapshot(assetData),
        deploymentIdentity: getCreateMarketDeploymentIdentity({
          formValues: newMarketForm.getValues(),
          predictedMarket: effectiveMarketAddress,
          hooksTemplate: storedTemplate,
          hooksInstanceAddress: storedInstance?.address,
        }),
        address,
        chainId: targetChainId,
      })
    }

    if (!isCompatible) {
      setDraftToResumeId(undefined)
      setSignatureRequested(false)
      setSignedFormFingerprint(undefined)
      toastError(t("borrower.createMarket.toasts.deploymentContextChanged"))
      if (!committedDraft) {
        removeDraftRecords(signingDraft.id)
        startFreshSigningContext()
      }
      return
    }

    const signingAsset = createTokenFromDraft(signingDraft)
    if (!signingAsset) return

    setDraftToResumeId(undefined)
    const pendingMessage = getPendingMessageForDraft(signingDraft.id)
    signMla({
      form: newMarketForm,
      timeSigned: signingDraft.timeSigned,
      borrowerProfile: signingDraft.borrowerProfile,
      asset: signingAsset,
      draftId: signingDraft.id,
      resumeMessage: pendingMessage?.message,
      marketIdentity: committedDraft
        ? {
            marketAddress: signingDraft.deploymentIdentity.predictedMarket,
            hooksFactory: signingDraft.deploymentIdentity.hooksFactory,
          }
        : undefined,
    })
  }, [
    assetData,
    address,
    createTokenFromDraft,
    draftToResumeId,
    getPendingMessageForDraft,
    hooksDataFetched,
    hooksInstances,
    hooksTemplates,
    effectiveMarketAddress,
    newMarketForm,
    removeDraftRecords,
    signMla,
    signingDraft,
    salt,
    startFreshSigningContext,
    targetChainId,
  ])

  const showSigningDraftDialog =
    signingDraftsRehydrated &&
    pendingSafeMessagesRehydrated &&
    isSafeSigning &&
    !!signingDraft &&
    signingDraft.version === 2 &&
    signingDraft.walletKind === "Safe" &&
    signingDraft.id !== activeDraftId

  const handleInvalidDeploy = (
    errors: FieldErrors<MarketValidationSchemaType>,
  ) => {
    setFinalOpen(false)

    const [field] = (
      Object.keys(errors) as (keyof MarketValidationSchemaType)[]
    ).filter((key) => FIELD_TO_STEP[key] !== undefined)

    if (!field) {
      toastError(t("borrower.createMarket.toasts.parametersIncomplete"))
      return
    }

    const message = errors[field]?.message
    toastError(
      typeof message === "string" && message.length > 0
        ? message
        : `Check the ${String(field)} field before deploying.`,
    )

    dispatch(setCreatingStep(FIELD_TO_STEP[field] as CreateMarketSteps))

    try {
      newMarketForm.setFocus(field)
    } catch {
      // Fields wired through setValue instead of register carry no ref to focus.
    }
  }

  const deployMarketFromForm = () => {
    const marketParams = newMarketForm.getValues()
    const deployRouting = getCreateMarketDeployRouting({
      implementationType: marketParams.implementationType,
      commitmentFeePercent: marketParams.commitmentFeePercent,
    })

    console.log(`Deploying market with MLA template ID: ${marketParams.mla}`)

    const activeSafeDraft =
      isSafeSigning &&
      signingDraft?.id === activeDraftId &&
      signingDraft?.version === 2
        ? signingDraft
        : undefined
    if (touGateState !== "unblocked" && !activeSafeDraft?.deployedMarket) {
      toastError(t("borrower.createMarket.toasts.termsNotAccepted"))
      return
    }
    let transferAccess = TransferAccess.Open
    if (marketParams.disableTransfers) {
      transferAccess = TransferAccess.Disabled
    } else if (marketParams.transferRequiresAccess) {
      transferAccess = TransferAccess.RequiresCredential
    }
    const mlaTemplateId =
      marketParams.mla !== undefined && marketParams.mla !== "noMLA"
        ? Number(marketParams.mla)
        : undefined

    if (
      activeSafeDraft &&
      hasCommittedCreateMarketDeployment(activeSafeDraft) &&
      address &&
      effectiveMarketAddress &&
      mlaSignature
    ) {
      const completionParams: CompleteDeployedV2MarketParams = {
        borrowerAddress: address,
        draftId: activeSafeDraft.id,
        salt: activeSafeDraft.salt,
        marketKind: activeSafeDraft.deploymentIdentity.marketKind,
        marketAddress: effectiveMarketAddress,
        transferAccess,
        timeSigned,
        mlaTemplateId,
        mlaSignature: mlaSignature.signature as string,
        deployWrapper: marketParams.deployWrapper,
      }
      setFinalOpen(true)
      if (activeSafeDraft.deployedMarket) {
        completeDeployedMarket(completionParams)
      } else {
        resumeSafeDeployment(completionParams)
      }
      return
    }

    if (
      address &&
      assetData &&
      tokenAsset &&
      selectedHooksTemplate &&
      mlaSignature
    ) {
      if (!validateRepaymentTerms()) return
      let roleProviderInputs: ReturnType<
        typeof getCreateMarketRoleProviderInputs
      >
      try {
        roleProviderInputs = getCreateMarketRoleProviderInputs({
          accessControl: marketParams.accessControl,
          borrower: address,
          chainId: targetChainId,
          hasExistingHooks: !!selectedHooksInstance,
          kycPolicies: marketParams.kycPolicies,
          salt,
        })
      } catch (error) {
        toastError(
          error instanceof Error
            ? error.message
            : t("borrower.createMarket.toasts.deploymentNotReady"),
        )
        return
      }
      const realParams: DeployNewV2MarketParams = {
        timeSigned,
        deployFingerprint: getCreateMarketFormFingerprint(marketParams),
        mlaTemplateId,
        mlaSignature: mlaSignature.signature as string,
        marketKind: deployRouting.marketKind,
        namePrefix: `${marketParams.namePrefix.trimEnd()} `,
        symbolPrefix: marketParams.symbolPrefix,
        annualInterestBips: Number(marketParams.annualInterestBips) * 100,
        delinquencyFeeBips: Number(marketParams.delinquencyFeeBips) * 100,
        reserveRatioBips: Number(marketParams.reserveRatioBips) * 100,
        ...getMarketDurationsInSeconds(marketParams),
        ...getRepaymentDeploymentTerms(marketParams),
        maxTotalSupply: marketParams.maxTotalSupply,
        assetData: tokenAsset,
        depositAccess: marketParams.depositRequiresAccess
          ? DepositAccess.RequiresCredential
          : DepositAccess.Open,
        withdrawalAccess: marketParams.withdrawalRequiresAccess
          ? WithdrawalAccess.RequiresCredential
          : WithdrawalAccess.Open,
        transferAccess,
        hooksTemplate: selectedHooksTemplate,
        hooksInstanceName: marketParams.policyName,
        salt,
        hooksAddress: selectedHooksInstance?.address,
        kycPolicies:
          !selectedHooksInstance && marketParams.accessControl === "kycPolicies"
            ? marketParams.kycPolicies
            : undefined,
        ...roleProviderInputs,
        minimumDeposit: marketParams.minimumDeposit,
        deployWrapper: marketParams.deployWrapper,
        draftId: activeSafeDraft?.id,
        ...(marketParams.marketType === "fixedTerm"
          ? {
              allowClosureBeforeTerm: !!marketParams.allowClosureBeforeTerm,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              fixedTermEndTime: marketParams.fixedTermEndTime as any,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              allowTermReduction: marketParams.allowTermReduction as any,
            }
          : {}),
        ...(marketParams.marketType === "periodicTerm"
          ? {
              firstWithdrawalWindowStart: Number(
                marketParams.firstWithdrawalWindowStart,
              ),
              periodDuration: Number(marketParams.periodDuration),
              withdrawalWindowDuration: Number(
                marketParams.withdrawalWindowDuration,
              ),
            }
          : {}),
        ...(deployRouting.marketKind === "revolving"
          ? { commitmentFeeBips: deployRouting.commitmentFeeBips }
          : {}),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any

      setFinalOpen(true)
      deployNewMarket(realParams)
    } else {
      toastError(t("borrower.createMarket.toasts.deploymentNotReady"))
    }
  }

  const handleDeployMarket = () => {
    // A Safe proposal or deployed market must retain its signed terms even if
    // its repayment date has now passed. Resume that operation; future-date
    // validation applies only before submitting a new deployment.
    if (
      isSafeSigning &&
      signingDraft?.id === activeDraftId &&
      hasCommittedCreateMarketDeployment(signingDraft)
    ) {
      deployMarketFromForm()
      return
    }
    newMarketForm.handleSubmit(deployMarketFromForm, handleInvalidDeploy)()
  }

  const handleClickDeploy = async () => {
    const activeSafeDraft =
      isSafeSigning &&
      signingDraft?.id === activeDraftId &&
      signingDraft?.version === 2
        ? signingDraft
        : undefined
    const activeCommittedDraft = hasCommittedCreateMarketDeployment(
      activeSafeDraft,
    )
      ? activeSafeDraft
      : undefined
    if (touGateState !== "unblocked" && !activeCommittedDraft?.deployedMarket) {
      toastError(t("borrower.createMarket.toasts.termsNotAccepted"))
      return
    }
    if (
      !assetData ||
      !tokenAsset ||
      (!selectedHooksTemplate && !activeCommittedDraft) ||
      !mlaSignature?.message ||
      !signer ||
      !address ||
      !effectiveMarketAddress
    ) {
      toastError(t("borrower.createMarket.toasts.deploymentNotReadyReload"))
      return
    }
    if (signer.chainId !== targetChainId) {
      toastError(t("borrower.createMarket.toasts.wrongWalletNetwork"))
      return
    }
    if (paramsChangedSinceSigning) {
      setFinalOpen(false)
      toastError(t("borrower.createMarket.toasts.settingsChangedAfterSigning"))
      handleDiscardSignature()
      return
    }

    setIsValidatingSignature(true)
    try {
      const formValues = newMarketForm.getValues()
      const currentSafeDeploymentIdentity =
        activeSafeDraft && !activeCommittedDraft && selectedHooksTemplate
          ? getCreateMarketDeploymentIdentity({
              formValues,
              predictedMarket: effectiveMarketAddress,
              hooksTemplate: selectedHooksTemplate,
              hooksInstanceAddress: selectedHooksInstance?.address,
            })
          : undefined
      const canRefreshUncommittedRefusalDraft =
        !!activeSafeDraft &&
        !activeCommittedDraft &&
        activeSafeDraft.formValues.mla === "noMLA" &&
        formValues.mla === "noMLA" &&
        activeSafeDraft.address === address.toLowerCase() &&
        activeSafeDraft.chainId === targetChainId &&
        activeSafeDraft.salt === salt &&
        activeSafeDraft.timeSigned === timeSigned

      if (isSafeSigning && !activeSafeDraft) {
        throw new Error("The Safe signing draft is no longer active")
      }
      const isActiveSafeDraftCompatible =
        !activeSafeDraft ||
        (activeCommittedDraft
          ? isCommittedCreateMarketDraftCompatible({
              draft: activeCommittedDraft,
              formValues,
              asset: getAssetSnapshot(assetData),
              address,
              chainId: targetChainId,
              salt,
              predictedMarket: effectiveMarketAddress,
            })
          : canRefreshUncommittedRefusalDraft ||
            (!!currentSafeDeploymentIdentity &&
              isCreateMarketDraftCompatible({
                draft: activeSafeDraft,
                formValues,
                asset: getAssetSnapshot(assetData),
                deploymentIdentity: currentSafeDeploymentIdentity,
                address,
                chainId: targetChainId,
              })))
      if (!isActiveSafeDraftCompatible) {
        toastError(t("borrower.createMarket.toasts.deploymentDetailsChanged"))
        handleDiscardSignature()
        return
      }

      const selectedMla = formValues.mla
      let currentMessage: string
      let refreshedBorrowerProfile: BorrowerProfile | undefined

      if (selectedMla === "noMLA") {
        currentMessage = DECLINE_MLA_ASSIGNMENT_MESSAGE.replace(
          "{{market}}",
          effectiveMarketAddress.toLowerCase(),
        ).replace("{{timeSigned}}", formatDate(timeSigned)!)
      } else {
        const profileResult = await refetchBorrowerProfile()
        if (profileResult.error || !profileResult.data) {
          throw new Error("Failed to refresh borrower profile")
        }
        refreshedBorrowerProfile = profileResult.data
        const currentMla = await getMlaFromForm(
          signer,
          newMarketForm,
          Number(selectedMla),
          timeSigned,
          profileResult.data,
          tokenAsset,
          salt,
          formValues.implementationType,
          NETWORKS_BY_ID[targetChainId as SupportedChainId],
          activeCommittedDraft
            ? {
                marketAddress:
                  activeCommittedDraft.deploymentIdentity.predictedMarket,
                hooksFactory:
                  activeCommittedDraft.deploymentIdentity.hooksFactory,
              }
            : undefined,
        )
        currentMessage = currentMla.message
      }

      if (currentMessage !== mlaSignature.message) {
        toastError(t("borrower.createMarket.toasts.marketOrBorrowerChanged"))
        handleDiscardSignature(refreshedBorrowerProfile)
        return
      }

      if (
        canRefreshUncommittedRefusalDraft &&
        activeSafeDraft &&
        currentSafeDeploymentIdentity
      ) {
        // No transaction exists yet, and the refusal still covers the same
        // address and time. Update the Safe recovery snapshot before deploy.
        dispatch(
          saveCreateMarketSigningDraft({
            ...activeSafeDraft,
            formValues: { ...formValues },
            asset: getAssetSnapshot(assetData),
            deploymentIdentity: currentSafeDeploymentIdentity,
          }),
        )
      }

      handleDeployMarket()
    } catch {
      setFinalOpen(false)
      toastError(t("borrower.createMarket.toasts.agreementValidationFailed"))
    } finally {
      setIsValidatingSignature(false)
    }
  }

  const [showSuccessPopup, setShowSuccessPopup] = useState(false)
  const [showErrorPopup, setShowErrorPopup] = useState(false)

  useEffect(() => {
    if (isError) {
      setShowErrorPopup(true)
    }
    if (isSuccess) {
      completeSafeMessage(mlaSignature?.pendingSafeMessageId)
      removeDraftRecords(activeDraftId)
      setActiveDraftId(undefined)
      setSignatureRequested(false)
      setSignedFormFingerprint(undefined)
      setShowSuccessPopup(true)
    }
  }, [
    activeDraftId,
    completeSafeMessage,
    isError,
    isSuccess,
    mlaSignature?.pendingSafeMessageId,
    removeDraftRecords,
  ])

  const handleResetModal = () => {
    setShowErrorPopup(false)
  }

  const handleGoToMarkets = () => {
    router.push(
      kycAuthorized && deployedMarketAddress
        ? `${ROUTES.borrower.market}/${deployedMarketAddress}?chainId=${SupportedChainId.Sepolia}`
        : ROUTES.borrower.root,
    )
  }

  useEffect(() => {
    newMarketForm.reset()
    dispatch(setInitialCreateState())
  }, [])

  if (touGateState === "unknown" && !canCompleteDeployedMarket) {
    return (
      <Box
        sx={{
          ...PageContainer,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "16px",
          overflowY: "auto",
        }}
      >
        {isAgreementFetching ? (
          <Loader />
        ) : (
          <>
            <Typography variant="text2" color={COLORS.santasGrey}>
              {t("borrower.createMarket.couldnTVerifyTermsUse")}
            </Typography>
            <Button
              variant="contained"
              size="large"
              onClick={() => refetchAgreementStatus()}
            >
              {t("common.buttons.retry")}
            </Button>
          </>
        )}
      </Box>
    )
  }

  if (touGateState === "blocked" && !canCompleteDeployedMarket) {
    return (
      <Box sx={{ ...PageContainer, overflowY: "auto" }}>
        <Box
          sx={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "24px",
            padding: "40px",
            paddingRight: "307px",
            paddingBottom: "160px",
          }}
        >
          <Box
            sx={{
              width: "52px",
              height: "52px",
              borderRadius: "14px",
              backgroundColor: COLORS.glitter,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <SvgIcon
              sx={{
                fontSize: "26px",
                "& path": { stroke: COLORS.ultramarineBlue },
              }}
            >
              <Docs />
            </SvgIcon>
          </Box>
          <Typography variant="title2" fontWeight={600} textAlign="center">
            {t("borrower.createMarket.termsUseUpdateRequired")}
          </Typography>
          <Typography
            variant="text2"
            color={COLORS.santasGrey}
            textAlign="center"
            sx={{ maxWidth: "440px", marginTop: "-8px" }}
          >
            {t("borrower.createMarket.creatingNewMarketsPausedUntil")}
          </Typography>
          <Button
            variant="contained"
            size="large"
            onClick={() => router.push(ROUTES.borrower.agreement)}
            sx={{ minWidth: "220px" }}
          >
            {t("common.buttons.reviewTermsUse")}
          </Button>
        </Box>
      </Box>
    )
  }

  return (
    <Box sx={PageContainer}>
      <Box sx={StepContainer}>
        <Box sx={StepHeader}>
          <Box sx={StepHeaderBar}>
            <StepCounterTitle
              current={currentNumber}
              total={steps.length - 1}
            />
            <Typography variant="title2">{t(currentTitle ?? "")}</Typography>
          </Box>
        </Box>

        {currentStep === CreateMarketSteps.POLICY && (
          <MarketPolicyForm
            form={newMarketForm}
            policyOptions={policyOptions}
            maxFixedTermDays={maxFixedTermDays}
          />
        )}

        {currentStep === CreateMarketSteps.BASIC && (
          <BasicSetupForm
            form={newMarketForm}
            tokenAsset={tokenAsset}
            tokens={tokens}
            isLoading={isLoading}
            setQuery={setQuery}
            query={query}
            handleSelect={handleSelect}
            handleChange={handleChange}
          />
        )}

        {currentStep === CreateMarketSteps.MLA && (
          <MlaForm form={newMarketForm} />
        )}

        {currentStep === CreateMarketSteps.FINANCIAL && (
          <flowVariant.FinancialForm
            form={newMarketForm}
            tokenAsset={tokenAsset}
            repaymentChainId={targetChainId}
            repaymentConstraints={selectedHooksInstance?.constraints}
            onFieldHover={setHoveredGlossaryId}
          />
        )}

        {currentStep === CreateMarketSteps.LRESTRICTIONS && (
          <LenderRestrictionsForm form={newMarketForm} />
        )}

        {currentStep === CreateMarketSteps.WRAPPER && (
          <WrapperForm form={newMarketForm} />
        )}

        {currentStep === CreateMarketSteps.CONFIRM && (
          <flowVariant.ConfirmationForm
            form={newMarketForm}
            tokenAsset={tokenAsset}
            borrowerProfile={borrowerProfile}
            handleDeploy={handleClickDeploy}
            salt={salt}
            timeSigned={timeSigned}
            onClickSign={handleSignMla}
            onDiscardSignature={handleDiscardSignature}
            signatureRequested={signatureRequested}
            paramsChangedSinceSigning={paramsChangedSinceSigning}
            isSigning={isSigning}
            isDeployReady={
              !!assetData &&
              !!tokenAsset &&
              hasCreateMarketDeploymentTarget({
                hasSelectedHooksTemplate: !!selectedHooksTemplate,
                hasCommittedDeployment:
                  signingDraft?.id === activeDraftId &&
                  hasCommittedCreateMarketDeployment(signingDraft),
              }) &&
              !isValidatingSignature
            }
            isDeployDialogOpen={finalOpen}
            mlaSignature={mlaSignature}
          />
        )}

        <Dialog open={showSigningDraftDialog} maxWidth="xs" fullWidth>
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: "20px",
              padding: "24px",
            }}
          >
            <Box sx={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <Typography variant="title3">
                {t("borrower.createMarket.resumeMarketSigning")}
              </Typography>
              <Typography variant="text3" color={COLORS.santasGrey}>
                {t("borrower.createMarket.signingDraftExistsSafeNetwork")}
              </Typography>
            </Box>
            <Box sx={{ display: "flex", gap: "8px" }}>
              <Button
                variant="contained"
                color="secondary"
                size="large"
                fullWidth
                onClick={handleDiscardSavedDraft}
              >
                {t("common.buttons.discard")}
              </Button>
              <Button
                variant="contained"
                size="large"
                fullWidth
                onClick={handleResumeSavedDraft}
              >
                {t("borrower.createMarket.resume")}
              </Button>
            </Box>
          </Box>
        </Dialog>

        <Dialog
          open={finalOpen}
          onClose={canDismissFinalDialog ? handleClickClose : undefined}
          disableEscapeKeyDown={!canDismissFinalDialog}
          sx={FinalDialogContainer}
        >
          {isError && !isDeploying && (
            <>
              <Box sx={DeployHeaderContainer}>
                <Box width="20px" height="20px" />
                <IconButton disableRipple onClick={handleClickClose}>
                  <SvgIcon fontSize="big" sx={DeployCloseButtonIcon}>
                    <Cross />
                  </SvgIcon>
                </IconButton>
              </Box>
              <Box padding="24px" sx={DeployContentContainer}>
                <Box margin="auto" sx={DeployMainContainer}>
                  <SvgIcon fontSize="colossal">
                    <CircledCrossRed />
                  </SvgIcon>

                  <Box sx={DeployTypoBox}>
                    <Typography variant="title3">
                      {t(
                        kycStep
                          ? "borrower.kyc.deployInterrupted"
                          : "common.states.error",
                      )}
                    </Typography>
                    <Typography variant="text3" sx={DeploySubtitle}>
                      {deployError?.message || t("common.errors.reachOut")}
                    </Typography>
                  </Box>
                </Box>

                <Box sx={DeployButtonContainer}>
                  <Button
                    variant="contained"
                    color="secondary"
                    size="large"
                    fullWidth
                    onClick={() => {
                      if (kycStep) {
                        router.push(
                          `${ROUTES.borrower.market}/${kycStep.marketAddress}?chainId=${SupportedChainId.Sepolia}`,
                        )
                        return
                      }
                      handleResetModal()
                      setFinalOpen(false)
                    }}
                  >
                    {t(
                      kycStep
                        ? "borrower.kyc.viewMarket"
                        : "borrower.createMarket.deploy.error.back",
                    )}
                  </Button>
                  <Button
                    variant="contained"
                    size="large"
                    fullWidth
                    onClick={() => {
                      handleResetModal()
                      if (kycStep) retryKyc()
                      else handleDeployMarket()
                    }}
                  >
                    {t(
                      kycStep
                        ? "borrower.kyc.retryAuthorization"
                        : "common.buttons.tryAgain",
                    )}
                  </Button>
                </Box>
              </Box>
            </>
          )}

          {isSuccess && !isDeploying && (
            <Box padding="24px" sx={DeployContentContainer}>
              <Box
                margin="auto"
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  rowGap: "24px",
                }}
              >
                <SvgIcon fontSize="colossal">
                  <CircledCheckBlue />
                </SvgIcon>

                <Box sx={DeployTypoBox}>
                  <Typography variant="title3">
                    {t("borrower.createMarket.deploy.success.title")}
                  </Typography>
                  <Typography variant="text3" sx={DeploySubtitle}>
                    {t(
                      kycAuthorized
                        ? "borrower.kyc.authorized"
                        : "borrower.createMarket.deploy.success.message",
                    )}
                  </Typography>
                </Box>
              </Box>

              <Box sx={DeployButtonContainer}>
                {newMarketForm.getValues("mla") === "wildcatMLA" && (
                  <Button
                    variant="contained"
                    color="secondary"
                    size="large"
                    fullWidth
                  >
                    {t("borrower.createMarket.deploy.success.mla")}
                  </Button>
                )}
                <Button
                  onClick={handleGoToMarkets}
                  variant="contained"
                  size="large"
                  fullWidth
                >
                  {t(
                    kycAuthorized
                      ? "borrower.kyc.viewMarket"
                      : "borrower.createMarket.deploy.success.markets",
                  )}
                </Button>
              </Box>
            </Box>
          )}

          {isDeploying && (
            <Box sx={DeployContentContainer} rowGap="24px">
              <Loader />

              <Box sx={DeployTypoBox} role="status">
                <Typography variant="text1">
                  {kycStep
                    ? t("borrower.kyc.deployStep", {
                        current: kycStep.current,
                        total: kycStep.total,
                      })
                    : t("borrower.createMarket.deploy.loading.title")}
                </Typography>
                <Typography variant="text3" sx={DeploySubtitle}>
                  {t(
                    kycStep
                      ? "borrower.kyc.deployPending"
                      : "borrower.createMarket.deploy.loading.message",
                  )}
                </Typography>
              </Box>
            </Box>
          )}
          {!isDeploying && !isError && !isSuccess && (
            <Box padding="24px" sx={DeployContentContainer} rowGap="24px">
              <Box sx={DeployTypoBox}>
                <Typography variant="text1">
                  {t("borrower.createMarket.deploymentDidNotStart")}
                </Typography>
                <Typography variant="text3" sx={DeploySubtitle}>
                  {t("borrower.createMarket.noTransactionWasSentReview")}
                </Typography>
              </Box>

              <Box sx={DeployButtonContainer}>
                <Button
                  variant="contained"
                  size="large"
                  fullWidth
                  onClick={() => setFinalOpen(false)}
                >
                  {t("common.buttons.close")}
                </Button>
              </Box>
            </Box>
          )}
        </Dialog>
      </Box>

      <Box sx={GlossaryColumn}>
        <GlossarySidebar
          items={glossaryItems}
          hideGlossary={!currentNumber || glossaryItems.length === 0}
          highlightedId={hoveredGlossaryId}
        />
      </Box>
    </Box>
  )
}

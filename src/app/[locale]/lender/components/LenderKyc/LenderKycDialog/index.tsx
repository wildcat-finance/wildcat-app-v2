"use client"

import { ReactNode, useEffect, useMemo, useRef, useState } from "react"

import {
  Box,
  Button,
  Dialog,
  IconButton,
  Skeleton,
  SvgIcon,
  Typography,
} from "@mui/material"
import { useTranslation } from "react-i18next"

import {
  isLenderKycTermsOutdated,
  useLenderKycCurrentTerms,
  useLenderKycWalletStatus,
} from "@/app/[locale]/lender/hooks/useLenderKyc"
import Cross from "@/assets/icons/cross_icon.svg"
import ExternalLink from "@/assets/icons/externalLink_icon.svg"
import { Alert } from "@/components/Alert"
import { AlertColor } from "@/components/Alert/type"
import { MiniLoader } from "@/components/Loader"
import { Trans } from "@/components/Translation"
import { LENDER_KYC_FIELD_MAX_LENGTH } from "@/config/lender-kyc"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useSafeMessageSigning } from "@/hooks/useSafeMessageSigning"
import { useLenderVerificationStatus } from "@/providers/lenderVerificationContext"
import { COLORS } from "@/theme/colors"
import { dayjs } from "@/utils/dayjs"
import { formatUnixMsAsDate, trimAddress } from "@/utils/formatters"
import { buildLenderKycMessage } from "@/utils/lenderKycMessage"

import { DisclosurePanel } from "./components/DisclosurePanel"
import {
  KycPrivacyNotice,
  KycTermsCheckbox,
  KycTermsStatement,
  TermsButton,
} from "./components/KycTermsCheckbox"
import { KycTextField } from "./components/KycTextField"
import { LenderTypeSelect } from "./components/LenderTypeSelect"
import { VerificationTermsText } from "./components/VerificationTermsText"
import {
  BodyInnerSx,
  BodySx,
  ContentLayerSx,
  DesktopDialogSx,
  DisclosureRowsSx,
  FieldsGridSx,
  FooterSx,
  HeaderSx,
  LoadingSkeletonSx,
  MessageTextSx,
  MobileCloseIconSx,
  MobileDialogSx,
  MobileTitleRowSx,
  ContinueIconSx,
  PrimaryButtonSx,
  ROW_HEIGHT,
  WalletRowSx,
} from "./style"
import { useLenderKycDialogState } from "./useLenderKycDialogState"

type DisclosureId = "terms" | "message"

export type LenderKycDialogProps = {
  open: boolean
  address: string
  chainId: number
  onClose: () => void
  onExited?: () => void
}

export const LenderKycDialog = ({
  open,
  address,
  chainId,
  onClose,
  onExited,
}: LenderKycDialogProps) => {
  const { t } = useTranslation()
  const isMobile = useMobileResolution()
  const { safeConnected } = useSafeMessageSigning()
  const state = useLenderKycDialogState({ open, address, chainId })
  const { data: walletStatus } = useLenderKycWalletStatus(address, chainId)
  const termsQuery = useLenderKycCurrentTerms(open)
  const currentTerms = walletStatus?.currentTerms
  // Signed before the current terms were published: the next signature
  // accepts the new version, so say so and offer the new text first.
  const hasUpdatedTerms =
    isLenderKycTermsOutdated(walletStatus) && !state.isVerified
  const isVerifiedWallet = useLenderVerificationStatus() === "verified"
  const title = isVerifiedWallet
    ? t("modals.lenderKyc.verifiedTitle")
    : t("modals.lenderKyc.title")

  const trimmedAddress = trimAddress(address)
  const [openPanel, setOpenPanel] = useState<DisclosureId | null>(null)
  // The last panel opened stays on top until another opens, so it covers the
  // other row while it closes.
  const [raisedPanel, setRaisedPanel] = useState<DisclosureId | null>(null)
  const [lockedBodyHeight, setLockedBodyHeight] = useState<number | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const termsToggleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!state.isLoading) return
    setOpenPanel(null)
    setLockedBodyHeight(null)
  }, [state.isLoading])

  const showPanel = (panel: DisclosureId) => {
    const body = bodyRef.current
    if (body) {
      body.scrollTop = 0
      setLockedBodyHeight(body.clientHeight)
    }
    setRaisedPanel(panel)
    setOpenPanel(panel)
  }

  const togglePanel = (panel: DisclosureId) => {
    if (openPanel === panel) setOpenPanel(null)
    else showPanel(panel)
  }

  // From a link in the form: focus moves to the panel's toggle before the
  // form fades out under it.
  const showTerms = () => {
    showPanel("terms")
    termsToggleRef.current?.focus()
  }

  const handlePanelTransitionEnd = () => {
    if (openPanel === null) setLockedBodyHeight(null)
  }

  const panelProps = (panel: DisclosureId) => ({
    isOpen: openPanel === panel,
    isRaised: raisedPanel === panel,
    isCovered: openPanel !== null && openPanel !== panel,
    onToggle: () => togglePanel(panel),
    onTransitionEnd: handlePanelTransitionEnd,
  })

  const messagePreview = useMemo(
    () =>
      buildLenderKycMessage({
        kind: state.isReturningLocked ? "ownership" : "details",
        address,
        chainId,
        nonce: t("modals.lenderKyc.messagePreviewNonce"),
        timeSigned: Date.now(),
        terms: currentTerms ?? {
          version: t("modals.lenderKyc.messagePreviewTerms"),
          plaintextSha256: t("modals.lenderKyc.messagePreviewTerms"),
        },
        details: state.details,
      }),
    [address, chainId, state.isReturningLocked, state.details, currentTerms, t],
  )

  const signErrorNotice: { color: AlertColor; text: string } | null =
    useMemo(() => {
      if (state.isUnavailable)
        return { color: "red", text: t("modals.lenderKyc.notices.unavailable") }
      if (state.signError === "declined")
        return { color: "amber", text: t("modals.lenderKyc.notices.declined") }
      if (state.signError === "walletMismatch")
        return {
          color: "amber",
          text: state.mismatchSigner
            ? t("modals.lenderKyc.notices.walletMismatchSigner", {
                address: trimAddress(state.mismatchSigner),
              })
            : t("modals.lenderKyc.notices.walletMismatch"),
        }
      if (state.signError === "failed")
        return { color: "red", text: t("modals.lenderKyc.notices.failed") }
      if (state.showInvalidNotice)
        return { color: "amber", text: t("modals.lenderKyc.notices.invalid") }
      return null
    }, [
      state.isUnavailable,
      state.signError,
      state.mismatchSigner,
      state.showInvalidNotice,
      t,
    ])

  const successNotice = useMemo(() => {
    if (!state.canContinue) return null
    if (state.lastOutcome === "skipped")
      return t("modals.lenderKyc.notices.signedNoDetails", {
        address: trimmedAddress,
      })
    if (state.mode === "returning" && state.lastOutcome === "unchanged")
      return t("modals.lenderKyc.notices.signedUnchanged", {
        address: trimmedAddress,
      })
    return t("modals.lenderKyc.notices.signedWithDetails", {
      address: trimmedAddress,
    })
  }, [state.canContinue, state.lastOutcome, state.mode, trimmedAddress, t])

  const primaryLabel = (() => {
    if (state.isSigning) return t("modals.lenderKyc.buttons.confirming")
    if (state.canContinue && isVerifiedWallet)
      return t("modals.lenderKyc.buttons.done")
    if (state.canContinue) return t("modals.lenderKyc.buttons.continue")
    if (state.signError === "walletMismatch")
      return t("modals.lenderKyc.buttons.signAgain")
    return t("modals.lenderKyc.buttons.sign")
  })()

  const caption = (() => {
    if (state.isSigning)
      return safeConnected
        ? t("modals.lenderKyc.captions.confirmingSafe")
        : t("modals.lenderKyc.captions.confirming")
    if (state.canContinue && isVerifiedWallet) return null
    if (state.canContinue) return t("modals.lenderKyc.captions.continue")
    if (state.isReturningLocked) return null
    if (!state.termsAccepted) return t("modals.lenderKyc.captions.tickTerms")
    return t("modals.lenderKyc.captions.sign")
  })()

  const handlePrimaryClick = () => {
    if (state.canContinue && isVerifiedWallet) {
      onClose()
      return
    }
    if (state.canContinue) {
      state.continueToSoma()
      return
    }
    state.sign()
  }

  const errorText = (field: "fullName" | "email" | "companyName") => {
    const error = state.fieldErrors[field]
    if (!error) return undefined
    if (error === "email") return t("modals.lenderKyc.errors.email")
    if (error === "invalidCharacters") {
      return t("modals.lenderKyc.errors.invalidCharacters")
    }
    return t("modals.lenderKyc.errors.tooLong", {
      max: LENDER_KYC_FIELD_MAX_LENGTH,
    })
  }

  const withLoadingSkeleton = (node: ReactNode) =>
    state.isLoading ? (
      <Skeleton variant="rounded" sx={LoadingSkeletonSx}>
        {node}
      </Skeleton>
    ) : (
      node
    )

  const renderForm = () => (
    <>
      <Box sx={FieldsGridSx}>
        {withLoadingSkeleton(
          <KycTextField
            id="lender-kyc-full-name"
            label={t("modals.lenderKyc.fields.fullName")}
            placeholder={t("modals.lenderKyc.fields.fullNamePlaceholder")}
            value={state.details.fullName}
            disabled={state.isSigning}
            readOnly={state.fieldsReadOnly}
            error={errorText("fullName")}
            onChange={(value) => state.updateField("fullName", value)}
            onBlur={() => state.touchField("fullName")}
          />,
        )}
        {withLoadingSkeleton(
          <KycTextField
            id="lender-kyc-email"
            type="email"
            label={t("modals.lenderKyc.fields.email")}
            placeholder={t("modals.lenderKyc.fields.emailPlaceholder")}
            value={state.details.email}
            disabled={state.isSigning}
            readOnly={state.fieldsReadOnly}
            error={errorText("email")}
            onChange={(value) => state.updateField("email", value)}
            onBlur={() => state.touchField("email")}
          />,
        )}
      </Box>

      {withLoadingSkeleton(
        <KycTextField
          id="lender-kyc-company"
          label={
            <>
              {t("modals.lenderKyc.fields.company")}{" "}
              <Box component="span" sx={{ color: COLORS.greySuit }}>
                {t("modals.lenderKyc.fields.optional")}
              </Box>
            </>
          }
          placeholder={t("modals.lenderKyc.fields.companyPlaceholder")}
          value={state.details.companyName}
          disabled={state.isSigning}
          readOnly={state.fieldsReadOnly}
          error={errorText("companyName")}
          onChange={(value) => state.updateField("companyName", value)}
          onBlur={() => state.touchField("companyName")}
        />,
      )}

      {withLoadingSkeleton(
        <LenderTypeSelect
          value={state.details.lenderTypes}
          disabled={state.isSigning}
          readOnly={state.fieldsReadOnly}
          onChange={(value) => state.updateField("lenderTypes", value)}
        />,
      )}

      {state.isVerified && !state.isEditing && !state.isSigning && (
        <Button
          variant="text"
          size="small"
          disableRipple
          onClick={state.startEditing}
          sx={{
            alignSelf: "flex-start",
            padding: 0,
            minWidth: 0,
            color: COLORS.blueRibbon,
            textDecoration: "underline",
            "&:hover": {
              color: COLORS.blueRibbon,
              textDecoration: "underline",
              backgroundColor: "transparent",
            },
          }}
        >
          {t("modals.lenderKyc.editDetails")}
        </Button>
      )}

      {withLoadingSkeleton(
        <KycTermsCheckbox
          checked={state.termsAccepted}
          disabled={state.isSigning || state.isVerified}
          onChange={state.setTermsAccepted}
          onOpenTerms={showTerms}
        />,
      )}

      {withLoadingSkeleton(<KycPrivacyNotice />)}
    </>
  )

  const renderBody = () => {
    if (state.isLoading) return renderForm()

    return (
      <>
        {hasUpdatedTerms && currentTerms && (
          <Alert
            color="blue"
            variant="text3"
            sx={{ maxWidth: "none" }}
            text={
              <Trans
                i18nKey="modals.lenderKyc.notices.termsUpdated"
                values={{
                  date: dayjs(currentTerms.effectiveDate)
                    .utc()
                    .format("DD MMM YYYY"),
                }}
                components={{ termsLink: <TermsButton onClick={showTerms} /> }}
              />
            }
          />
        )}
        {state.isReturningLocked && (
          <Alert
            color={isVerifiedWallet ? "green" : "blue"}
            variant="text3"
            sx={{ maxWidth: "none" }}
            text={t(
              isVerifiedWallet
                ? "modals.lenderKyc.notices.verified"
                : "modals.lenderKyc.notices.returning",
            )}
          />
        )}
        {isVerifiedWallet &&
          state.mode === "new" &&
          !state.isVerified &&
          !state.isUnavailable && (
            <Alert
              color="green"
              variant="text3"
              sx={{ maxWidth: "none" }}
              text={t("modals.lenderKyc.notices.verifiedNoRecord")}
            />
          )}
        {state.mode === "returning" && state.isVerified && state.savedAt && (
          <Alert
            color="blue"
            variant="text3"
            sx={{ maxWidth: "none" }}
            text={t("modals.lenderKyc.notices.loaded", {
              date: formatUnixMsAsDate(Date.parse(state.savedAt)),
            })}
          />
        )}
        {state.resumesSafeRequest && (
          <Alert
            color="blue"
            variant="text3"
            sx={{ maxWidth: "none" }}
            text={t("modals.lenderKyc.notices.safePending")}
          />
        )}

        {state.isReturningLocked ? (
          <KycTermsStatement onOpenTerms={showTerms} />
        ) : (
          renderForm()
        )}
      </>
    )
  }

  return (
    <Dialog
      data-hj-suppress
      open={open}
      onClose={onClose}
      maxWidth={false}
      aria-labelledby="lender-kyc-dialog-title"
      TransitionProps={{ onExited }}
      sx={isMobile ? MobileDialogSx : DesktopDialogSx}
    >
      {isMobile ? (
        <Box sx={MobileTitleRowSx}>
          <Box width="20px" height="20px" flexShrink={0} />
          <Typography
            id="lender-kyc-dialog-title"
            component="h2"
            variant="mobText1"
            textAlign="center"
            color={COLORS.blackRock}
          >
            {title}
          </Typography>
          <IconButton
            disableRipple
            onClick={onClose}
            aria-label={t("modals.lenderKyc.close")}
          >
            <SvgIcon sx={MobileCloseIconSx}>
              <Cross />
            </SvgIcon>
          </IconButton>
        </Box>
      ) : (
        <Box sx={HeaderSx}>
          <Typography
            id="lender-kyc-dialog-title"
            component="h2"
            variant="title3"
            color={COLORS.bunker}
          >
            {title}
          </Typography>
          <IconButton
            disableRipple
            onClick={onClose}
            aria-label={t("modals.lenderKyc.close")}
          >
            <SvgIcon fontSize="big">
              <Cross />
            </SvgIcon>
          </IconButton>
        </Box>
      )}

      <Box ref={bodyRef} sx={BodySx(openPanel !== null)}>
        <Box sx={BodyInnerSx(lockedBodyHeight)}>
          <Box
            sx={ContentLayerSx(openPanel !== null)}
            aria-hidden={openPanel !== null}
          >
            <Box sx={WalletRowSx}>
              <Typography variant="text3" color={COLORS.santasGrey}>
                {t("modals.lenderKyc.connectedWallet")}
              </Typography>
              <Typography variant="text3" color={COLORS.blackRock}>
                {trimmedAddress}
              </Typography>
            </Box>
            {renderBody()}
          </Box>
          {state.isLoading ? (
            <Box sx={DisclosureRowsSx(2)}>
              {[0, 1].map((row) => (
                <Skeleton
                  key={row}
                  variant="rounded"
                  height={ROW_HEIGHT}
                  sx={{ ...LoadingSkeletonSx, flexShrink: 0 }}
                />
              ))}
            </Box>
          ) : (
            <>
              <Box sx={DisclosureRowsSx(2)} />
              <DisclosurePanel
                {...panelProps("terms")}
                row={1}
                buttonRef={termsToggleRef}
                label={
                  openPanel === "terms"
                    ? t("modals.lenderKyc.hideTerms")
                    : t("modals.lenderKyc.showTerms")
                }
              >
                <VerificationTermsText
                  terms={termsQuery.data}
                  isError={termsQuery.isError}
                  onRetry={() => termsQuery.refetch()}
                />
              </DisclosurePanel>
              <DisclosurePanel
                {...panelProps("message")}
                row={0}
                label={
                  openPanel === "message"
                    ? t("modals.lenderKyc.hideMessage")
                    : t("modals.lenderKyc.showMessage")
                }
              >
                <Typography
                  variant="text4"
                  component="p"
                  color={COLORS.blackRock}
                >
                  <Box component="span" sx={MessageTextSx}>
                    {messagePreview}
                  </Box>
                </Typography>
              </DisclosurePanel>
            </>
          )}
        </Box>
      </Box>

      <Box sx={FooterSx}>
        {state.isDirty && !state.isSigning && !signErrorNotice && (
          <Alert
            color="blue"
            variant="text3"
            sx={{ maxWidth: "none" }}
            text={t("modals.lenderKyc.notices.edited")}
          />
        )}
        {signErrorNotice && !state.isSigning && (
          <Alert
            color={signErrorNotice.color}
            variant="text3"
            sx={{ maxWidth: "none" }}
            text={signErrorNotice.text}
          />
        )}
        {successNotice && (
          <Alert
            color="green"
            variant="text3"
            sx={{ maxWidth: "none" }}
            text={successNotice}
          />
        )}
        <Button
          variant="contained"
          size="large"
          fullWidth
          disabled={!state.canContinue && !state.canSign}
          onClick={handlePrimaryClick}
          sx={PrimaryButtonSx}
        >
          {state.isSigning && <MiniLoader />}
          {primaryLabel}
          {state.canContinue && !isVerifiedWallet && (
            <SvgIcon viewBox="0 0 16 16" sx={ContinueIconSx}>
              <ExternalLink />
            </SvgIcon>
          )}
        </Button>
        {caption && (
          <Typography
            variant={isMobile ? "mobText4" : "text4"}
            component="p"
            color={COLORS.santasGrey}
            textAlign="center"
          >
            {caption}
          </Typography>
        )}
      </Box>
    </Dialog>
  )
}

"use client"

import { useRef, useState } from "react"

import { Box, Button, ButtonBase, Typography, useTheme } from "@mui/material"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import { useAccount } from "wagmi"

import { useBorrowerInvitationExists } from "@/app/[locale]/borrower/hooks/useBorrowerInvitation"
import type { ServiceAgreementPartyInput } from "@/app/api/service-agreement/interface"
import { Trans } from "@/components/Translation"
import { useCurrentServiceAgreement } from "@/hooks/useCurrentServiceAgreement"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import {
  useServiceAgreementVersion,
  useServiceAgreementVersions,
} from "@/hooks/useServiceAgreementVersions"
import { ROUTES } from "@/routes"
import { COLORS } from "@/theme/colors"
import { dayjs } from "@/utils/dayjs"
import { currentReturnTarget } from "@/utils/returnTarget"
import { requiresBorrowerInvitationAcceptance } from "@/utils/serviceAgreementState"
import { formatServiceAgreementVersionLabel } from "@/utils/serviceAgreementVersions"

import { AgreementText } from "../AgreementText"
import { ReacceptButton } from "../ReacceptButton"
import { SignButton } from "../SignButton"

export const AgreementPage = ({
  party,
}: {
  party: ServiceAgreementPartyInput
}) => {
  const { t } = useTranslation()
  const theme = useTheme()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const requestedVersion = searchParams.get("version")
  const currentQuery = useCurrentServiceAgreement()
  const currentAgreement = currentQuery.data
  // Treat an explicit selection as historical until the current version is
  // known. Never fall back to current text or signing while history loads.
  const isHistorical =
    requestedVersion !== null && requestedVersion !== currentAgreement?.version
  const historicalQuery = useServiceAgreementVersion(
    isHistorical ? requestedVersion : null,
  )
  const versionsQuery = useServiceAgreementVersions()
  const displayedQuery = isHistorical ? historicalQuery : currentQuery
  const displayedAgreement = displayedQuery.data
  const displayedVersion = requestedVersion ?? currentAgreement?.version
  const { touState, touCurrentVersion, touAcceptedVersion, isAgreementSigned } =
    useNetworkGate({
      agreementParty: party,
    })
  const [historyOpen, setHistoryOpen] = useState(false)
  const readerRef = useRef<HTMLDivElement>(null)
  const historyToggleRef = useRef<HTMLButtonElement>(null)
  const canSign =
    !isHistorical &&
    displayedQuery.isSuccess &&
    !!displayedAgreement &&
    displayedAgreement.version === touCurrentVersion?.version &&
    displayedAgreement.plaintextSha256 === touCurrentVersion?.plaintextSha256

  const selectVersion = (version?: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (!version || version === currentAgreement?.version) {
      params.delete("version")
    } else {
      params.set("version", version)
    }
    if (historyOpen) historyToggleRef.current?.focus()
    setHistoryOpen(false)
    if (readerRef.current) readerRef.current.scrollTop = 0
    // Switching documents replaces this page's selection. Back/Cancel still
    // returns to the page that opened the terms, rather than every selection.
    const query = params.toString()
    router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false })
  }

  const isBorrower = party === "Borrower"
  const { address } = useAccount()
  const shouldCheckBorrowerInvitation =
    !isHistorical && isBorrower && touState === "neverSigned"
  const {
    data: invitationStatus,
    isSuccess: isInvitationResolved,
    isError: isInvitationError,
    refetch: refetchInvitation,
  } = useBorrowerInvitationExists(
    shouldCheckBorrowerInvitation ? address?.toLowerCase() : undefined,
  )
  const hasPendingInvitation = invitationStatus !== undefined

  // Lenders retain their initial onboarding flow. A borrower's first
  // acceptance belongs to the invitation flow only while an invitation is
  // waiting there - otherwise that route dead-ends and they sign here.
  const isReview = touState === "signedCurrent"
  const needsBorrowerInvitation =
    shouldCheckBorrowerInvitation &&
    isInvitationResolved &&
    requiresBorrowerInvitationAcceptance(
      party,
      isAgreementSigned,
      hasPendingInvitation,
    )
  const needsBorrowerFirstAcceptance =
    shouldCheckBorrowerInvitation &&
    isInvitationResolved &&
    !hasPendingInvitation
  const needsReacceptance =
    !needsBorrowerInvitation &&
    (touState === "stale" ||
      touState === "staleWithinGrace" ||
      touState === "staleExpired" ||
      touState === "declined")
  const needsLenderSignature = party === "Lender" && touState === "neverSigned"

  const handleDownload = () => {
    if (!displayedAgreement || !displayedQuery.isSuccess) return
    window.open(
      `/api/service-agreement/versions/${encodeURIComponent(
        displayedAgreement.version,
      )}/download`,
      "_blank",
      "noopener,noreferrer",
    )
  }

  return (
    <Box
      className="text"
      sx={{
        padding: "72px 0 3px",
        width: "100%",
        flex: "1 1 auto",
        minHeight: 0,
        position: "relative",
        overflow: "hidden",
        boxSizing: "border-box",
        display: "flex",
        justifyContent: "center",
        [theme.breakpoints.down("md")]: {
          padding: "32px 12px 12px",
          background: "white",
          borderRadius: "14px",
          height: "calc(100vh - 72px)",
        },
      }}
    >
      <Box
        sx={{
          maxWidth: "690px",
          width: "100%",
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-start",
          [theme.breakpoints.down("md")]: {
            justifyContent: "start",
          },
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            columnGap: "14px",
            rowGap: "8px",
            marginBottom: "24px",
            [theme.breakpoints.down("md")]: {
              flexWrap: "wrap",
              marginBottom: "16px",
            },
          }}
        >
          <Typography variant="title2" fontWeight={600} textAlign="center">
            <Trans i18nKey="agreement.page.title" />
          </Typography>
        </Box>

        <Box
          sx={{
            width: "100%",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "8px 16px",
            marginBottom: "20px",
            flexShrink: 0,
          }}
        >
          <Typography variant="text3" color={COLORS.blackRock07}>
            {displayedVersion &&
              formatServiceAgreementVersionLabel(displayedVersion)}
            {displayedAgreement &&
              ` · ${dayjs(displayedAgreement.effectiveDate)
                .utc()
                .format("DD MMM YYYY")}`}
          </Typography>
          <Button
            ref={historyToggleRef}
            variant="text"
            size="small"
            aria-expanded={historyOpen}
            aria-controls="terms-version-history"
            onClick={() => {
              setHistoryOpen(!historyOpen)
              if (readerRef.current) readerRef.current.scrollTop = 0
            }}
            sx={{ minWidth: 0, padding: "4px 0", height: "auto", gap: "6px" }}
          >
            {historyOpen ? "Hide history" : "Version history"}
            <span aria-hidden="true">{historyOpen ? "−" : "+"}</span>
          </Button>
        </Box>

        <Box
          ref={readerRef}
          sx={{
            width: "100%",
            minHeight: 0,
            flex: "1 1 auto",
            overflowY: "auto",
            overflowX: "hidden",
            paddingBottom: { xs: "96px", md: "112px" },
            scrollbarWidth: "thin",
            scrollbarColor: `${COLORS.greySuit} transparent`,
          }}
        >
          {historyOpen && (
            <Box
              id="terms-version-history"
              role="region"
              aria-label={t("agreement.versions.label")}
              sx={{ borderTop: `1px solid ${COLORS.whiteLilac}`, mb: 3 }}
            >
              {versionsQuery.isLoading && (
                <Typography variant="text3" sx={{ py: 2 }}>
                  {t("common.states.loadingEllipsis")}
                </Typography>
              )}
              {versionsQuery.isError && (
                <Button variant="text" onClick={() => versionsQuery.refetch()}>
                  {t("agreement.versions.retryLoad")}
                </Button>
              )}
              {versionsQuery.data?.map((version) => {
                const isSelected = version.version === displayedVersion
                const isAccepted =
                  version.version === touAcceptedVersion?.version &&
                  version.plaintextSha256 === touAcceptedVersion.plaintextSha256
                const status = !version.isAvailable
                  ? "Text unavailable"
                  : [version.isCurrent && "Current", isAccepted && "Accepted"]
                      .filter(Boolean)
                      .join(" · ")
                return (
                  <ButtonBase
                    key={version.version}
                    aria-current={isSelected ? "page" : undefined}
                    disabled={!version.isAvailable}
                    onClick={() => selectVersion(version.version)}
                    sx={{
                      width: "100%",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "16px",
                      padding: "12px 8px",
                      textAlign: "left",
                      borderBottom: `1px solid ${COLORS.whiteLilac}`,
                      color: isSelected
                        ? COLORS.ultramarineBlue
                        : COLORS.blackRock,
                      "&:hover": { backgroundColor: COLORS.alabaster },
                      "&.Mui-focusVisible": {
                        outline: `2px solid ${COLORS.ultramarineBlue}`,
                        outlineOffset: "-2px",
                      },
                      "&.Mui-disabled": { color: COLORS.santasGrey },
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        component="div"
                        variant="text3"
                        color="inherit"
                        fontWeight={isSelected ? 600 : 500}
                        sx={{ fontSize: "14px", lineHeight: "20px" }}
                      >
                        {formatServiceAgreementVersionLabel(version.version)}
                      </Typography>
                      {status && (
                        <Typography
                          component="div"
                          variant="text4"
                          color={COLORS.blackRock07}
                          sx={{
                            mt: "2px",
                            fontSize: "12px",
                            lineHeight: "18px",
                          }}
                        >
                          {status}
                        </Typography>
                      )}
                    </Box>
                    <Typography
                      variant="text4"
                      color={COLORS.blackRock07}
                      sx={{
                        fontSize: "13px",
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      {dayjs(version.effectiveDate).utc().format("DD MMM YYYY")}
                    </Typography>
                  </ButtonBase>
                )
              })}
            </Box>
          )}

          {isHistorical && (
            <Typography
              component="div"
              variant="text3"
              color="text.secondary"
              sx={{ mb: 2 }}
            >
              {displayedQuery.isSuccess && displayedAgreement
                ? "This is an earlier version of the terms. "
                : "You’ve selected a previous or unavailable version. "}
              <Button variant="text" onClick={() => selectVersion()}>
                {t("agreement.versions.viewCurrent")}
              </Button>
            </Typography>
          )}

          {displayedQuery.isError ? (
            <Box role="alert">
              <Typography variant="text3">
                {isHistorical
                  ? "This Terms of Use version is unavailable. Its original text may be missing, or it could not be loaded."
                  : "The current Terms of Use could not be loaded."}
              </Typography>
              <Button variant="text" onClick={() => displayedQuery.refetch()}>
                {t("common.buttons.retry")}
              </Button>
            </Box>
          ) : (
            <AgreementText
              key={displayedAgreement?.version ?? requestedVersion}
              markdown={displayedAgreement?.plaintext}
              isLoading={displayedQuery.isLoading}
              sx={{
                maxHeight: { xs: "none", md: "none" },
                overflowX: "visible",
                overflowY: "visible",
                paddingBottom: { xs: 0, md: 0 },
              }}
            />
          )}
        </Box>

        <Box
          sx={{
            position: "absolute",
            left: "50%",
            transform: "translateX(-50%)",
            bottom: "0",
            height: "180px",
            width: "690px",
            backgroundImage:
              "linear-gradient(3deg, #FFFFFF 40%, #FFFFFF00 73%)",
            pointerEvents: "none",
            [theme.breakpoints.down("md")]: {
              width: "calc(100% - 8px)",
              paddingX: "6px",
              borderRadius: "14px",
            },
          }}
        />
      </Box>

      <Box
        sx={{
          position: "absolute",
          bottom: "0",
          width: "100%",
          justifyContent: "center",
          paddingBottom: "44px",
          display: "flex",
          gap: "16px",
          zIndex: 1,
          [theme.breakpoints.down("md")]: {
            paddingBottom: "12px",
            paddingX: "12px",
            gap: "6px",
            width: "100%",
          },
        }}
      >
        {(isReview || isHistorical || displayedQuery.isError) && (
          <Button
            variant="contained"
            color="secondary"
            size="large"
            onClick={() => router.replace(currentReturnTarget(party))}
            sx={{
              width: "168.63px",
              height: "44px",
              [theme.breakpoints.down("md")]: {
                width: "100%",
              },
            }}
          >
            <Trans i18nKey="common.buttons.cancel" />
          </Button>
        )}
        {canSign && needsBorrowerInvitation && (
          <Button
            variant="contained"
            size="large"
            onClick={() => router.push(ROUTES.borrower.invitation)}
            sx={{
              width: "168.63px",
              height: "44px",
              [theme.breakpoints.down("md")]: {
                width: "100%",
              },
            }}
          >
            {t("agreement.completeInvitation")}
          </Button>
        )}
        {shouldCheckBorrowerInvitation && isInvitationError && (
          <Button
            variant="contained"
            size="large"
            onClick={() => refetchInvitation()}
            sx={{
              width: "168.63px",
              height: "44px",
              [theme.breakpoints.down("md")]: {
                width: "100%",
              },
            }}
          >
            {t("common.buttons.retry")}
          </Button>
        )}
        {canSign && (needsReacceptance || needsBorrowerFirstAcceptance) && (
          <ReacceptButton party={party} />
        )}
        {canSign && needsLenderSignature && <SignButton />}

        <Button
          variant="contained"
          color="secondary"
          size="large"
          onClick={handleDownload}
          disabled={!displayedAgreement || !displayedQuery.isSuccess}
          sx={{
            width: "168.63px",
            height: "44px",
            [theme.breakpoints.down("md")]: {
              width: "100%",
            },
          }}
        >
          <Trans i18nKey="common.buttons.download" />
        </Button>
      </Box>
    </Box>
  )
}

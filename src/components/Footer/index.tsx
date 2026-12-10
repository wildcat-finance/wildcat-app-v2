"use client"

import { Box, Button, Divider, Typography } from "@mui/material"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslation } from "react-i18next"
import { useAccount } from "wagmi"

import {
  useLenderKycEntryAvailable,
  useLenderKycTermsOutdated,
} from "@/app/[locale]/lender/hooks/useLenderKyc"
import { useLenderKycStatusDot } from "@/app/[locale]/lender/hooks/useLenderKycStatusDot"
import { StatusDot } from "@/components/StatusDot"
import { useMobileResolution } from "@/hooks/useMobileResolution"
import { useNetworkGate } from "@/hooks/useNetworkGate"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import { useWagmiHydrated } from "@/hooks/useWagmiHydrated"
import { useLenderVerificationStatus } from "@/providers/lenderVerificationContext"
import { useAppDispatch } from "@/store/hooks"
import { setLenderKycDialogOpen } from "@/store/slices/lenderKycDialogSlice/lenderKycDialogSlice"
import { setTouModalOpen } from "@/store/slices/touModalSlice/touModalSlice"
import { COLORS } from "@/theme/colors"
import { isServiceAgreementPath } from "@/utils/serviceAgreementParty"

import { formatDeployDate } from "./deployInfo"
import { ContentContainer, DeployInfoSx } from "./style"

const getCommitInfo = (isMobile: boolean) => {
  if (
    process.env.NODE_ENV !== "production" ||
    !process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA
  )
    return null

  return (
    <Box sx={DeployInfoSx}>
      <Link
        href={`${process.env.NEXT_PUBLIC_GIT_WILDCAT_URL}/${process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA}`}
        target="_blank"
        style={{
          display: "flex",
          justifyContent: "center",
          color: isMobile ? COLORS.white06 : COLORS.santasGrey,
        }}
      >
        <Typography
          variant="text4"
          color={isMobile ? COLORS.white06 : COLORS.santasGrey}
        >
          {process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA.slice(0, 7)}
        </Typography>
      </Link>

      <Box
        sx={{
          width: "2px",
          height: "2px",
          borderRadius: "50%",
          bgcolor: { xs: COLORS.white06, md: COLORS.santasGrey },
        }}
      />

      <Typography
        variant="text4"
        sx={{
          textAlign: { xs: "center", md: "left" },
          color: { xs: COLORS.white06, md: COLORS.santasGrey },
        }}
      >
        {formatDeployDate(process.env.BUILD_TIME)}
      </Typography>
    </Box>
  )
}

type FooterProps = { showFooter?: boolean; showDivider?: boolean }

export const Footer = ({
  showFooter = true,
  showDivider = true,
}: FooterProps) => {
  const dispatch = useAppDispatch()
  const isMobile = useMobileResolution()

  const { t } = useTranslation()
  const pathname = usePathname()
  const showFooterOnPage = !isServiceAgreementPath(pathname)

  // "Terms of Use status" opens the ToU status/re-acceptance modal on
  // demand (bypasses the session dismissal). Hidden without a wallet.
  const { address } = useAccount()
  const hasWallet = useWagmiHydrated() && !!address
  const { touState } = useNetworkGate()
  const verification = useLenderVerificationStatus()
  const handleOpenTouModal = () => dispatch(setTouModalOpen(true))
  const touAttentionColor =
    touState === "staleWithinGrace"
      ? COLORS.galliano
      : (touState === "staleExpired" || touState === "declined") &&
        COLORS.dullRed
  const touDot = touAttentionColor && <StatusDot color={touAttentionColor} />

  // "Get Verified" opens the verification dialog; the dot is explained in
  // useLenderKycStatusDot.
  const kycTermsOutdated = useLenderKycTermsOutdated(isMobile)
  let kycEntryLabel = t("lender.kyc.sidebar.button")
  if (verification === "verified") {
    kycEntryLabel = kycTermsOutdated
      ? t("lender.kyc.sidebar.resign")
      : t("lender.kyc.sidebar.verified")
  }
  const { chainId } = useSelectedNetwork()
  const kycEntryAvailable = useLenderKycEntryAvailable()
  const kycStatusDot = useLenderKycStatusDot(
    isMobile && kycEntryAvailable ? address : undefined,
    chainId,
  )
  const handleOpenKycDialog = () => dispatch(setLenderKycDialogOpen(true))
  const kycDot = verification !== "verified" && kycStatusDot && (
    <StatusDot {...kycStatusDot} />
  )

  const COMMIT_INFO = getCommitInfo(isMobile)

  if (isMobile) {
    return (
      <Box marginTop="4px">
        {showDivider && <Divider sx={{ borderColor: COLORS.white06 }} />}

        <Box
          sx={{
            padding: "24px 20px 20px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "8px",
          }}
        >
          {/* Agreement pages have the ToU actions themselves and suppress the
              modal - match the desktop footer and hide the button there. */}
          {hasWallet && showFooterOnPage && (
            <Button
              size="small"
              variant="contained"
              color="secondary"
              sx={{
                borderRadius: "8px",
                color: COLORS.white,
                bgcolor: COLORS.white03,
                "&:hover": { color: COLORS.white, bgcolor: COLORS.white03 },
              }}
              onClick={handleOpenTouModal}
            >
              {t("common.buttons.termsUseStatus")}
              {touDot}
            </Button>
          )}

          {verification && showFooterOnPage && (
            <Button
              size="small"
              variant="contained"
              color="secondary"
              sx={{
                borderRadius: "8px",
                color: COLORS.white,
                bgcolor: COLORS.white03,
                "&:hover": { color: COLORS.white, bgcolor: COLORS.white03 },
              }}
              onClick={handleOpenKycDialog}
            >
              {kycEntryLabel}
              {kycDot}
            </Button>
          )}

          <Link
            href="https://docs.wildcat.finance/legal/protocol-ui-privacy-policy"
            target="_blank"
            style={{
              display: "flex",
              textDecoration: "none",
            }}
          >
            <Typography
              variant="text4"
              color={COLORS.white06}
              sx={{ textDecoration: "underline" }}
            >
              {t("common.links.privacyPolicy")}
            </Typography>
          </Link>

          <Typography variant="text4" textAlign="center" color={COLORS.white06}>
            {t("footer.rights")}
          </Typography>

          {COMMIT_INFO}
        </Box>
      </Box>
    )
  }

  if (showFooter) {
    return (
      <Box sx={ContentContainer}>
        {showFooterOnPage && (
          <>
            {hasWallet && (
              <Button
                size="small"
                variant="contained"
                color="secondary"
                sx={{
                  borderRadius: "8px",
                  marginBottom: "8px",
                }}
                onClick={handleOpenTouModal}
              >
                {t("common.buttons.termsUseStatus")}
                {touDot}
              </Button>
            )}

            <Link
              href="/api/service-agreement/current/download"
              target="_blank"
              style={{
                display: "flex",
                textDecoration: "none",
                marginBottom: "4px",
              }}
            >
              <Typography variant="text4" sx={{ display: "flex", gap: "2px" }}>
                {t("footer.agreement")}{" "}
                {/* eslint-disable-next-line i18next/no-literal-string */}
                <Box sx={{ rotate: "270deg" }} aria-hidden="true">
                  ⇤
                </Box>
              </Typography>
            </Link>

            <Link
              href="https://docs.wildcat.finance/legal/protocol-ui-privacy-policy"
              target="_blank"
              style={{
                display: "flex",
                textDecoration: "none",
                marginBottom: "8px",
              }}
            >
              <Typography variant="text4">
                {t("common.links.privacyPolicy")}
              </Typography>
            </Link>
          </>
        )}

        <Typography
          variant="text4"
          color={COLORS.santasGrey}
          sx={{ marginBottom: COMMIT_INFO ? "2px" : 0 }}
        >
          {t("footer.rights")}
        </Typography>

        {COMMIT_INFO}
      </Box>
    )
  }

  return null
}

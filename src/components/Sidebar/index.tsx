"use client"

import { Box, Divider, useTheme } from "@mui/material"
import { usePathname } from "next/navigation"

import { LenderKycSidebarCard } from "@/app/[locale]/lender/components/LenderKyc/LenderKycSidebarCard"
import { LenderKycVerifiedBadge } from "@/app/[locale]/lender/components/LenderKyc/LenderKycVerifiedBadge"
import {
  useLenderKycConnectEntry,
  useLenderKycTermsOutdated,
} from "@/app/[locale]/lender/hooks/useLenderKyc"
import { Footer } from "@/components/Footer"
import { BorrowerDashboardSidebar } from "@/components/Sidebar/BorrowerDashboardSidebar"
import { BorrowerSidebar } from "@/components/Sidebar/BorrowerSidebar"
import { CreateMarketSidebar } from "@/components/Sidebar/CreateMarketSidebar"
import { LenderDashboardSidebar } from "@/components/Sidebar/LenderDashboardSidebar"
import { LenderMarketSidebar } from "@/components/Sidebar/LenderMarketSidebar"
import { LenderNavSidebar } from "@/components/Sidebar/LenderNavSidebar"
import { LenderListSidebar } from "@/components/Sidebar/LendersListSidebar"
import { MarketSidebar } from "@/components/Sidebar/MarketSidebar"
import { isLenderPath } from "@/hooks/useNetworkGate"
import { useLenderVerificationStatus } from "@/providers/lenderVerificationContext"
import { ROUTES } from "@/routes"
import { useAppSelector } from "@/store/hooks"
import { COLORS } from "@/theme/colors"
import { isServiceAgreementPath } from "@/utils/serviceAgreementParty"

import { EditPolicySidebar } from "./EditPolicySidebar"
import { TelegramBanner } from "../TelegramBanner"

export const Sidebar = () => {
  const pathname = usePathname()
  const theme = useTheme()
  const isAgreementPath = isServiceAgreementPath(pathname)
  const verificationState = useLenderVerificationStatus()
  const termsOutdated = useLenderKycTermsOutdated(isLenderPath(pathname))
  const isVerifiedOnlyMarket = useAppSelector(
    (state) => state.lenderMarketRouting.isVerifiedOnly,
  )
  const connectEntry = useLenderKycConnectEntry()
  const kycCardState =
    verificationState ?? (connectEntry ? "notStarted" : undefined)
  const showKycCard =
    !!kycCardState &&
    kycCardState !== "verified" &&
    !(pathname.includes(ROUTES.lender.market) && isVerifiedOnlyMarket)

  if (isAgreementPath) return null

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        flex: "0 0 267px",
        minWidth: "267px",
        width: "267px",
        minHeight: 0,
        borderRight: `1px solid ${COLORS.blackRock006}`,
        overflow: "hidden",
        overflowY: "auto",
        [theme.breakpoints.down("md")]: {
          display: "none",
        },
      }}
    >
      <Box marginBottom="auto">
        {(pathname === ROUTES.lender.root ||
          pathname === ROUTES.lender.myMarkets ||
          pathname === ROUTES.lender.allMarkets) && <LenderNavSidebar />}
        {pathname === ROUTES.borrower.root && <BorrowerDashboardSidebar />}
        {pathname.includes(ROUTES.borrower.market) && <MarketSidebar />}
        {(pathname.includes(ROUTES.borrower.profile) ||
          pathname.includes(ROUTES.lender.profile)) && <BorrowerSidebar />}
        {/* {pathname.includes(ROUTES.borrower.profile) && <BorrowerSidebar />} */}
        {pathname.includes(ROUTES.lender.market) && <LenderMarketSidebar />}
        {pathname === ROUTES.borrower.createMarket && <CreateMarketSidebar />}
        {pathname === ROUTES.borrower.lendersList && <LenderListSidebar />}
        {pathname === ROUTES.borrower.policy && <EditPolicySidebar />}
        {/* {pathname === ROUTES.borrower.notifications && <NotificationsSidebar />} */}
      </Box>

      <Box sx={{ width: "100%", marginTop: "auto" }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            "&:empty + hr": { display: "none" },
          }}
        >
          <TelegramBanner />
          {showKycCard && (
            <Box sx={{ width: "232px", mx: "auto" }}>
              <LenderKycSidebarCard state={kycCardState} />
            </Box>
          )}
          {verificationState === "pending" && termsOutdated && (
            <Box
              sx={{
                width: "232px",
                mx: "auto",
                mt: showKycCard ? "4px" : 0,
              }}
            >
              <LenderKycVerifiedBadge resign />
            </Box>
          )}
        </Box>

        {kycCardState && (
          <Divider
            sx={{
              width: "232px",
              mx: "auto",
              mt: "12px",
              mb: showKycCard ? "16px" : "12px",
              borderColor: COLORS.whiteLilac,
            }}
          />
        )}

        {verificationState === "verified" && termsOutdated !== undefined && (
          <Box sx={{ width: "232px", mx: "auto", mb: "2px" }}>
            <LenderKycVerifiedBadge resign={termsOutdated} />
          </Box>
        )}

        <Footer />
      </Box>
    </Box>
  )
}

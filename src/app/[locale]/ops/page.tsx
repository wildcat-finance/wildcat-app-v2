"use client"

import { useEffect, useState } from "react"

import { Box, Skeleton, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import AuthWrapper from "@/components/AuthWrapper"
import { useSelectedNetwork } from "@/hooks/useSelectedNetwork"
import {
  getKycFactoryAddress,
  getKycRegistryAddress,
} from "@/lib/kyc/deployments"
import { LenderKycApiError } from "@/lib/lenderKyc/apiClient"
import { COLORS } from "@/theme/colors"

import { BorrowerAllowancesSection } from "./components/BorrowerAllowancesSection"
import { KycAdminSection } from "./components/KycAdminSection"
import { LenderKycTable } from "./components/LenderKycTable"
import { LenderRegistrySection } from "./components/LenderRegistrySection"
import { OpsSection, OpsSectionSwitcher } from "./components/OpsSectionSwitcher"
import { useOpsLenderKyc } from "./hooks/useOpsLenderKyc"

const OpsPageContainer = {
  height: "calc(100vh - 43px - 43px - 52px)",
  overflow: "auto",
  padding: "52px 20px 0 44px",
  display: "flex",
  flexDirection: "column",
}

const OpsStatusFallback = ({
  title,
  subtitle,
}: {
  title: string
  subtitle: string
}) => (
  <Box
    sx={{
      width: "100%",
      minHeight: "60vh",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "12px",
      padding: "48px 20px",
      textAlign: "center",
    }}
  >
    <Typography variant="title2" color={COLORS.blackRock}>
      {title}
    </Typography>
    <Typography
      variant="text2"
      sx={{ color: COLORS.santasGrey, maxWidth: "420px" }}
    >
      {subtitle}
    </Typography>
  </Box>
)

const OpsPanel = () => {
  const { t } = useTranslation()
  const { chainId } = useSelectedNetwork()
  const kycFactory = getKycFactoryAddress(chainId)
  const kycRegistry = getKycRegistryAddress(chainId)
  const { data, isLoading, error, errorUpdateCount, isForbidden } =
    useOpsLenderKyc()
  const [lastError, setLastError] = useState<unknown>()
  const [section, setActiveSection] = useState<OpsSection>("verifications")

  useEffect(() => {
    if (error) setLastError(error)
    else if (data) setLastError(undefined)
  }, [error, data])

  const liveData = isForbidden ? undefined : data
  const loadFailed = !liveData && errorUpdateCount > 0
  const showSkeleton = isLoading && errorUpdateCount === 0
  const activeError = error ?? lastError
  const isStorageUnavailable =
    activeError instanceof LenderKycApiError && activeError.status === 503

  if (isForbidden) {
    return (
      <OpsStatusFallback
        title={t("ops.lenderKyc.noAccess.title")}
        subtitle={t("ops.lenderKyc.noAccess.subtitle")}
      />
    )
  }

  if (loadFailed) {
    return (
      <OpsStatusFallback
        title={t("ops.lenderKyc.loadError.title")}
        subtitle={t(
          isStorageUnavailable
            ? "ops.lenderKyc.loadError.storageSubtitle"
            : "ops.lenderKyc.loadError.subtitle",
        )}
      />
    )
  }

  if (showSkeleton || !liveData) {
    return (
      <Box data-hj-suppress sx={{ ...OpsPageContainer, rowGap: "8px" }}>
        {["first", "second", "third", "fourth"].map((key) => (
          <Skeleton
            key={key}
            height="52px"
            width="100%"
            sx={{ bgcolor: COLORS.athensGrey }}
          />
        ))}
      </Box>
    )
  }

  const activeSection: OpsSection =
    ((section === "kyc" || section === "allowances") && !kycFactory) ||
    (section === "registry" && !kycRegistry)
      ? "verifications"
      : section

  return (
    <Box data-hj-suppress sx={OpsPageContainer}>
      <OpsSectionSwitcher
        activeSection={activeSection}
        setActiveSection={setActiveSection}
        showKyc={!!kycFactory}
        showRegistry={!!kycRegistry}
      />
      {activeSection === "verifications" && <LenderKycTable />}
      {activeSection === "kyc" && kycFactory && (
        <KycAdminSection key={chainId} chainId={chainId} factory={kycFactory} />
      )}
      {activeSection === "allowances" && kycFactory && (
        <BorrowerAllowancesSection
          key={chainId}
          chainId={chainId}
          factory={kycFactory}
        />
      )}
      {activeSection === "registry" && kycRegistry && (
        <LenderRegistrySection
          key={chainId}
          chainId={chainId}
          registry={kycRegistry}
        />
      )}
    </Box>
  )
}

const OpsPage = () => {
  const { t } = useTranslation()

  return (
    <AuthWrapper title={t("ops.title")} loginMessage={t("ops.loginMessage")}>
      <OpsPanel />
    </AuthWrapper>
  )
}

export default OpsPage

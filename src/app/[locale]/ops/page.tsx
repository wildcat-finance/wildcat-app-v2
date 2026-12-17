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
import { LenderProfilesSection } from "./components/LenderProfilesSection"
import { OpsSection, OpsSectionSwitcher } from "./components/OpsSectionSwitcher"
import { useOpsLenderKyc } from "./hooks/useOpsLenderKyc"
import { panelStyle } from "./style"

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
  const {
    data,
    isLoading,
    error,
    errorUpdateCount,
    isForbidden,
    isError,
    dataUpdatedAt,
  } = useOpsLenderKyc()
  const [lastError, setLastError] = useState<unknown>()
  const [section, setSection] = useState<OpsSection>("profiles")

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
      <Box data-hj-suppress sx={panelStyle}>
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

  const activeSection = kycFactory ? section : "profiles"

  return (
    <Box data-hj-suppress sx={panelStyle}>
      <OpsSectionSwitcher
        activeSection={activeSection}
        setActiveSection={setSection}
        showKyc={!!kycFactory}
      />
      {activeSection === "profiles" && (
        <LenderProfilesSection
          key={chainId}
          chainId={chainId}
          registry={kycRegistry}
          data={liveData}
          stale={isError}
          dataUpdatedAt={dataUpdatedAt}
        />
      )}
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

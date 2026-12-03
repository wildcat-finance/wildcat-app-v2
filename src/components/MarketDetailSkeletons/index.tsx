import { Box, Divider, Skeleton } from "@mui/material"
import { useTranslation } from "react-i18next"

import {
  MarketHeaderDetailsRow,
  MarketHeaderInfoContainer,
  MarketHeaderStatusRow,
  MarketHeaderTitleRow,
  MarketHeaderUpperContainer,
} from "@/components/MarketHeader/style"
import { COLORS } from "@/theme/colors"

const skeletonStyle = {
  bgcolor: COLORS.athensGrey,
  borderRadius: "12px",
}

const sectionWidth = {
  width: "100%",
  maxWidth: "807px",
}

const LENDER_CHARTS = ["capacity", "debt", "withdrawals"]
const LEGEND_CARDS = ["first", "second", "third"]

export const MarketHeaderSkeleton = () => {
  const { t } = useTranslation()
  return (
    <Box sx={MarketHeaderUpperContainer}>
      <Box sx={MarketHeaderInfoContainer}>
        <Box sx={MarketHeaderTitleRow}>
          <Skeleton
            height="32px"
            width="320px"
            sx={{ ...skeletonStyle, flex: "0 1 320px", minWidth: 0 }}
          />
          <Box sx={MarketHeaderStatusRow}>
            <Skeleton
              variant="rounded"
              width={165}
              height={22}
              sx={{ ...skeletonStyle, borderRadius: "999px" }}
              aria-label={t("marketDetails.header.loadingStatus")}
            />
          </Box>
        </Box>

        <Box
          sx={{
            ...MarketHeaderDetailsRow,
            justifyContent: "space-between",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Skeleton height="24px" width="120px" sx={skeletonStyle} />
            <Skeleton height="22px" width="180px" sx={skeletonStyle} />
          </Box>
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: "4px",
            }}
          >
            <Skeleton height="22px" width="160px" sx={skeletonStyle} />
            <Skeleton height="14px" width="140px" sx={skeletonStyle} />
          </Box>
        </Box>
      </Box>
    </Box>
  )
}

export const StandaloneActionsSkeleton = () => (
  <Box sx={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
    <Skeleton
      height="28px"
      width="118px"
      sx={{ ...skeletonStyle, borderRadius: "8px" }}
    />
    <Skeleton
      height="28px"
      width="175px"
      sx={{ ...skeletonStyle, borderRadius: "8px" }}
    />
  </Box>
)

export const ActionsRowSkeleton = () => (
  <Box
    sx={{
      ...sectionWidth,
      height: "28px",
      display: "flex",
      columnGap: "6px",
      overflow: "hidden",
    }}
  >
    <Skeleton height="28px" width="110px" sx={skeletonStyle} />
    <Skeleton height="28px" width="120px" sx={skeletonStyle} />
    <Skeleton height="28px" width="142px" sx={skeletonStyle} />
  </Box>
)

export const TransactionCardsSkeleton = ({
  height = "153px",
}: {
  height?: string
}) => (
  <Box
    sx={{
      width: "100%",
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
      gap: "12px",
    }}
  >
    <Skeleton
      height={height}
      width="100%"
      sx={{ ...skeletonStyle, borderRadius: "20px" }}
    />
    <Skeleton
      height={height}
      width="100%"
      sx={{ ...skeletonStyle, borderRadius: "20px" }}
    />
  </Box>
)

const BarChartSkeleton = ({ legendCards }: { legendCards?: number }) => (
  <Box sx={{ marginTop: "12px" }}>
    <Box sx={{ display: "flex", justifyContent: "space-between" }}>
      <Skeleton height="32px" width="180px" sx={skeletonStyle} />
      <Skeleton height="32px" width="120px" sx={skeletonStyle} />
    </Box>
    <Skeleton
      height="24px"
      width="100%"
      sx={{ ...skeletonStyle, mt: "24px" }}
    />
    {legendCards ? (
      <Box sx={{ display: "flex", gap: "16px", mt: "24px" }}>
        {LEGEND_CARDS.slice(0, legendCards).map((key) => (
          <Skeleton
            key={key}
            height="90px"
            width="100%"
            sx={{ ...skeletonStyle, borderRadius: "8px" }}
          />
        ))}
      </Box>
    ) : (
      <Box sx={{ display: "flex", gap: "28px", mt: "16px" }}>
        {LEGEND_CARDS.map((key) => (
          <Skeleton key={key} height="16px" width="140px" sx={skeletonStyle} />
        ))}
      </Box>
    )}
  </Box>
)

export const ChartSectionSkeleton = ({
  isLender = false,
  sections,
}: {
  isLender?: boolean
  sections?: number
}) => (
  <Box>
    {isLender ? (
      <Box sx={{ display: "flex", flexDirection: "column", gap: "28px" }}>
        {LENDER_CHARTS.map((key) => (
          <BarChartSkeleton key={key} />
        ))}
      </Box>
    ) : (
      <BarChartSkeleton legendCards={2} />
    )}
    <Divider sx={{ margin: "40px 0 44px" }} />
  </Box>
)

export const BorrowerTransactionsSkeleton = () => (
  <Box sx={{ minHeight: "178px" }}>
    <ActionsRowSkeleton />
    <Divider sx={{ margin: "32px 0" }} />
    <TransactionCardsSkeleton />
  </Box>
)

export const LenderTransactionsSkeleton = () => (
  <Box sx={{ width: "100%" }}>
    <ActionsRowSkeleton />
    <Divider sx={{ margin: "32px 0" }} />
    <TransactionCardsSkeleton height="280px" />
    <Skeleton
      height="120px"
      width="100%"
      sx={{ ...skeletonStyle, borderRadius: "12px", mt: "12px" }}
    />
    <Skeleton
      height="52px"
      width="100%"
      sx={{ ...skeletonStyle, borderRadius: "12px", mt: "12px" }}
    />
    <Divider sx={{ margin: "28px 0" }} />
    <BarChartSkeleton legendCards={3} />
  </Box>
)

export const AccountRowsSkeleton = () => (
  <Box
    sx={{
      ...sectionWidth,
      display: "flex",
      flexDirection: "column",
      gap: "20px",
      minHeight: "148px",
    }}
  >
    <Skeleton height="36px" width="100%" sx={skeletonStyle} />
    <Skeleton height="36px" width="100%" sx={skeletonStyle} />
    <Skeleton height="36px" width="100%" sx={skeletonStyle} />
  </Box>
)

export const MarketRecordsSkeleton = ({
  isMobile = false,
}: {
  isMobile?: boolean
}) => (
  <Box
    display="flex"
    flexDirection="column"
    padding={isMobile ? "8px 0" : "32px 16px"}
    rowGap="8px"
  >
    <Skeleton
      height={isMobile ? "60px" : "52px"}
      width="100%"
      sx={{ bgcolor: COLORS.athensGrey }}
    />
    <Skeleton
      height={isMobile ? "60px" : "52px"}
      width="100%"
      sx={{ bgcolor: COLORS.athensGrey }}
    />
    <Skeleton
      height={isMobile ? "60px" : "52px"}
      width="100%"
      sx={{ bgcolor: COLORS.athensGrey }}
    />
  </Box>
)

export const DescriptionSkeleton = ({
  withHeader = false,
}: {
  withHeader?: boolean
}) => (
  <Box sx={{ ...sectionWidth, minHeight: withHeader ? "180px" : "132px" }}>
    {withHeader && (
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: "16px",
        }}
      >
        <Skeleton height="28px" width="180px" sx={skeletonStyle} />
        <Skeleton height="28px" width="72px" sx={skeletonStyle} />
      </Box>
    )}
    <Box
      sx={{
        padding: "20px",
        borderRadius: "14px",
        border: `1px solid ${COLORS.athensGrey}`,
      }}
    >
      <Skeleton height="22px" width="92%" sx={skeletonStyle} />
      <Skeleton
        height="22px"
        width="86%"
        sx={{ ...skeletonStyle, mt: "10px" }}
      />
      <Skeleton
        height="22px"
        width="64%"
        sx={{ ...skeletonStyle, mt: "10px" }}
      />
    </Box>
  </Box>
)

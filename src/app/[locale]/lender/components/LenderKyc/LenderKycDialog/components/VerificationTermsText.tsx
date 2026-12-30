import { Box, Button, Skeleton, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import { Markdown } from "@/components/Markdown"
import { LenderKycTermsContent } from "@/lib/lenderKyc/types"
import { COLORS } from "@/theme/colors"
import { dayjs } from "@/utils/dayjs"

import { TermsTextSx } from "../style"

type VerificationTermsTextProps = {
  terms?: LenderKycTermsContent
  isError: boolean
  onRetry: () => void
}

export const VerificationTermsText = ({
  terms,
  isError,
  onRetry,
}: VerificationTermsTextProps) => {
  const { t } = useTranslation()

  if (isError) {
    return (
      <Box role="alert">
        <Typography variant="text3" component="p" color={COLORS.blackRock}>
          {t("lenderKyc.modal.termsLoadError")}
        </Typography>
        <Button
          variant="text"
          size="small"
          onClick={onRetry}
          sx={{ padding: 0, minWidth: 0, color: COLORS.blueRibbon }}
        >
          {t("lenderKyc.modal.termsRetry")}
        </Button>
      </Box>
    )
  }

  if (!terms) {
    return (
      <Box sx={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton
            // eslint-disable-next-line react/no-array-index-key
            key={i}
            variant="rounded"
            height={10}
            width={i === 5 ? "60%" : "100%"}
            sx={{ borderRadius: "4px" }}
          />
        ))}
      </Box>
    )
  }

  return (
    <>
      <Typography
        variant="text4"
        component="p"
        color={COLORS.santasGrey}
        sx={{ marginBottom: "8px" }}
      >
        {t("lenderKyc.modal.termsLastUpdated", {
          version: terms.label,
          date: dayjs(terms.effectiveDate).utc().format("DD MMM YYYY"),
        })}
      </Typography>
      <Box sx={TermsTextSx}>
        <Markdown markdown={terms.plaintext} />
      </Box>
    </>
  )
}

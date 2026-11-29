import { Box, Button, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

export const WrapperLookupError = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation()
  return (
    <Box role="alert">
      <Typography variant="text3">
        {t("marketDetails.wrapper.lookupError")}
      </Typography>
      <Button onClick={onRetry}>
        {t("marketDetails.destinations.section.tryAgain")}
      </Button>
    </Box>
  )
}

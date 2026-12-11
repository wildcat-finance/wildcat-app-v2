import { Box, SvgIcon, Typography } from "@mui/material"
import { useTranslation } from "react-i18next"

import Info from "@/assets/icons/info_icon.svg"
import { CreateMarketSteps } from "@/store/slices/createMarketSidebarSlice/createMarketSidebarSlice"
import { COLORS } from "@/theme/colors"

import { GlossarySidebarProps } from "./interface"
import { GlossaryContainer, GlossaryItem as GlossaryItemStyle } from "./style"
import { getCreateMarketFlowVariant } from "../../flow-variants"

export const GlossarySidebar = ({
  hideGlossary,
  items,
  marketType,
  step,
  highlightedId,
}: GlossarySidebarProps) => {
  const { t } = useTranslation()
  const glossaryItems =
    items ??
    getCreateMarketFlowVariant(undefined).getGlossaryItems(
      step ?? CreateMarketSteps.POLICY,
      t,
      marketType,
    )
  const hasActiveHighlight = Boolean(
    highlightedId && glossaryItems.some((item) => item.id === highlightedId),
  )

  if (hideGlossary)
    return (
      <Box
        sx={{
          width: "267px",
          minWidth: "267px",
          height: "100%",
        }}
      />
    )

  return (
    <Box sx={GlossaryContainer}>
      <SvgIcon sx={{ "& path": { fill: COLORS.greySuit } }}>
        <Info />
      </SvgIcon>

      <Typography variant="text1" sx={{ margin: "12px 0 26px" }}>
        {t("borrower.createMarket.glossary")}
      </Typography>

      {glossaryItems.map((block) => {
        const isHighlighted = hasActiveHighlight && block.id === highlightedId
        return (
          <Box
            key={`${block.title}-${block.description}`}
            sx={{
              ...GlossaryItemStyle,
              opacity: hasActiveHighlight && !isHighlighted ? 0.45 : 1,
              backgroundColor: isHighlighted
                ? COLORS.whiteSmoke
                : "transparent",
            }}
          >
            <Typography
              variant={isHighlighted ? "text3Highlighted" : "text3"}
              color={COLORS.blackRock}
            >
              {`‣ ${block.title}`}
            </Typography>

            <Typography
              variant="text3"
              color={isHighlighted ? COLORS.manate : COLORS.santasGrey}
              sx={{ transition: "color 160ms ease" }}
            >
              {block.description}
            </Typography>
          </Box>
        )
      })}
    </Box>
  )
}

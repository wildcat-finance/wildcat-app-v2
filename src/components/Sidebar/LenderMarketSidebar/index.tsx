import * as React from "react"

import {
  Box,
  Button,
  Divider,
  Skeleton,
  SvgIcon,
  Typography,
} from "@mui/material"
import { useTranslation } from "react-i18next"

import AnalyticsIcon from "@/assets/icons/analytics_icon.svg"
import BorrowAndRepayIcon from "@/assets/icons/borrowAndRepay_icon.svg"
import ComposabilityIcon from "@/assets/icons/composability_icon.svg"
import LenderBorrowerIcon from "@/assets/icons/lenderBorrower_icon.svg"
import MarketEventsIcon from "@/assets/icons/marketEvents_icon.svg"
import StatusAndDetailsIcon from "@/assets/icons/statusAndDetails_icon.svg"
import SummaryIcon from "@/assets/icons/summary_icon.svg"
import TokenWrapIcon from "@/assets/icons/tokenWrap_icon.svg"
import WithdrawalAndRequestsIcon from "@/assets/icons/withdrawalAndRequests_icon.svg"
import { BackButton } from "@/components/BackButton"
import { MenuItemButton } from "@/components/Sidebar/MarketSidebar/style"
import { ROUTES } from "@/routes"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import {
  LenderMarketSections,
  setSection,
} from "@/store/slices/lenderMarketRoutingSlice/lenderMarketRoutingSlice"
import { COLORS } from "@/theme/colors"

export const LenderMarketSidebar = () => {
  const { t } = useTranslation()

  const dispatch = useAppDispatch()

  const currentSection = useAppSelector(
    (state) => state.lenderMarketRouting.currentSection,
  )

  const isLoading = useAppSelector(
    (state) => state.lenderMarketRouting.isLoading,
  )

  const isLender = useAppSelector((state) => state.lenderMarketRouting.isLender)

  const withdrawalsCount = useAppSelector(
    (state) => state.lenderMarketRouting.withdrawalsCount,
  )

  const destinationsCount = useAppSelector(
    (state) => state.lenderMarketRouting.destinationsCount,
  )

  const handleChangeSection = (newSection: LenderMarketSections) => {
    dispatch(setSection(newSection))
  }

  const hideDescriptionSection = useAppSelector(
    (state) => state.hideMarketSections.description,
  )

  const hideAnalyticsSection = useAppSelector(
    (state) => state.hideMarketSections.analytics,
  )

  return (
    <Box
      sx={{
        minWidth: "267px",
        padding: "32px 12px 0px",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Box position="sticky" top="32px">
        <BackButton title="Back To Markets" back link={ROUTES.lender.root} />

        {isLoading && (
          <Box display="flex" flexDirection="column" rowGap="4px" width="100%">
            <Skeleton
              height="44px"
              width="100%"
              sx={{ bgcolor: COLORS.athensGrey, borderRadius: "10px" }}
            />

            <Skeleton
              height="44px"
              width="100%"
              sx={{ bgcolor: COLORS.athensGrey, borderRadius: "10px" }}
            />

            <Skeleton
              height="44px"
              width="100%"
              sx={{ bgcolor: COLORS.athensGrey, borderRadius: "10px" }}
            />
          </Box>
        )}

        {!isLoading && (
          <Box display="flex" flexDirection="column" rowGap="4px" width="100%">
            {isLender && (
              <Button
                variant="text"
                size="medium"
                onClick={() =>
                  handleChangeSection(LenderMarketSections.TRANSACTIONS)
                }
                sx={{
                  ...MenuItemButton,
                  backgroundColor:
                    currentSection === LenderMarketSections.TRANSACTIONS
                      ? COLORS.whiteSmoke
                      : "transparent",
                }}
              >
                <SvgIcon sx={{ marginRight: "10px" }}>
                  <BorrowAndRepayIcon />
                </SvgIcon>
                {t("lenderMarketDetails.sidebar.actions")}
              </Button>
            )}

            <Button
              variant="text"
              size="medium"
              onClick={() => handleChangeSection(LenderMarketSections.STATUS)}
              sx={{
                ...MenuItemButton,
                backgroundColor:
                  currentSection === LenderMarketSections.STATUS
                    ? COLORS.whiteSmoke
                    : "transparent",
              }}
            >
              <SvgIcon sx={{ marginRight: "10px" }}>
                <StatusAndDetailsIcon />
              </SvgIcon>
              {t("lenderMarketDetails.sidebar.status")}
            </Button>

            {!hideAnalyticsSection && (
              <Button
                variant="text"
                size="medium"
                onClick={() =>
                  handleChangeSection(LenderMarketSections.ANALYTICS)
                }
                sx={{
                  ...MenuItemButton,
                  backgroundColor:
                    currentSection === LenderMarketSections.ANALYTICS
                      ? COLORS.whiteSmoke
                      : "transparent",
                }}
              >
                <SvgIcon sx={{ marginRight: "10px" }}>
                  <AnalyticsIcon />
                </SvgIcon>
                {t("lenderMarketDetails.sidebar.analytics")}
              </Button>
            )}

            {!hideDescriptionSection && (
              <Button
                variant="text"
                size="medium"
                onClick={() =>
                  handleChangeSection(LenderMarketSections.SUMMARY)
                }
                sx={{
                  ...MenuItemButton,
                  backgroundColor:
                    currentSection === LenderMarketSections.SUMMARY
                      ? COLORS.whiteSmoke
                      : "transparent",
                }}
              >
                <SvgIcon
                  sx={{
                    marginRight: "10px",
                  }}
                >
                  <SummaryIcon />
                </SvgIcon>
                {t("lenderMarketDetails.description.title")}
              </Button>
            )}

            {isLender && (
              <Button
                variant="text"
                size="medium"
                onClick={() =>
                  handleChangeSection(LenderMarketSections.REQUESTS)
                }
                sx={{
                  ...MenuItemButton,
                  backgroundColor:
                    currentSection === LenderMarketSections.REQUESTS
                      ? COLORS.whiteSmoke
                      : "transparent",
                }}
              >
                <SvgIcon sx={{ marginRight: "10px" }}>
                  <WithdrawalAndRequestsIcon />
                </SvgIcon>
                {t("lenderMarketDetails.sidebar.requests")}
                {!!withdrawalsCount && (
                  <Box
                    sx={{
                      width: "20px",
                      height: "20px",
                      borderRadius: "4px",
                      bgcolor: COLORS.whiteSmoke,

                      display: "flex",
                      justifyContent: "center",
                      alignItems: "center",

                      marginLeft: "auto",
                    }}
                  >
                    <Typography
                      variant="text4Highlighted"
                      color={COLORS.santasGrey}
                    >
                      {withdrawalsCount}
                    </Typography>
                  </Box>
                )}
              </Button>
            )}

            <Button
              variant="text"
              size="medium"
              onClick={() =>
                handleChangeSection(LenderMarketSections.BORROWER_PROFILE)
              }
              sx={{
                ...MenuItemButton,
                backgroundColor:
                  currentSection === LenderMarketSections.BORROWER_PROFILE
                    ? COLORS.whiteSmoke
                    : "transparent",
              }}
            >
              <SvgIcon sx={{ marginRight: "10px" }}>
                <LenderBorrowerIcon />
              </SvgIcon>
              {t("lenderMarketDetails.sidebar.borrowerProfile")}
            </Button>

            <Button
              variant="text"
              size="medium"
              onClick={() =>
                handleChangeSection(LenderMarketSections.MARKET_HISTORY)
              }
              sx={{
                ...MenuItemButton,
                backgroundColor:
                  currentSection === LenderMarketSections.MARKET_HISTORY
                    ? COLORS.whiteSmoke
                    : "transparent",
              }}
            >
              <SvgIcon sx={{ marginRight: "10px" }}>
                <MarketEventsIcon />
              </SvgIcon>
              {t("lenderMarketDetails.sidebar.marketHistory")}
            </Button>

            {isLender && (
              <>
                <Divider sx={{ margin: "6px 0px" }} />

                <Button
                  variant="text"
                  size="medium"
                  onClick={() =>
                    handleChangeSection(LenderMarketSections.WRAP_DEBT_TOKEN)
                  }
                  sx={{
                    ...MenuItemButton,
                    backgroundColor:
                      currentSection === LenderMarketSections.WRAP_DEBT_TOKEN
                        ? COLORS.whiteSmoke
                        : "transparent",
                  }}
                >
                  <SvgIcon
                    sx={{
                      marginRight: "10px",
                      "& path": { fill: COLORS.blackRock },
                    }}
                  >
                    <TokenWrapIcon />
                  </SvgIcon>
                  {t("lenderMarketDetails.sidebar.wrapDebtToken")}

                  <Box
                    sx={{
                      display: "flex",
                      padding: "0px 6px",
                      borderRadius: "4px",
                      backgroundColor: COLORS.glitter,
                      marginLeft: "auto",
                    }}
                  >
                    <Typography variant="text4" color={COLORS.ultramarineBlue}>
                      New
                    </Typography>
                  </Box>
                </Button>
              </>
            )}

            {destinationsCount > 0 && (
              <>
                {!isLender && <Divider sx={{ margin: "6px 0px" }} />}

                <Button
                  variant="text"
                  size="medium"
                  onClick={() =>
                    handleChangeSection(LenderMarketSections.DESTINATIONS)
                  }
                  sx={{
                    ...MenuItemButton,
                    backgroundColor:
                      currentSection === LenderMarketSections.DESTINATIONS
                        ? COLORS.whiteSmoke
                        : "transparent",
                    "&:hover .MuiSvgIcon-root": { color: COLORS.hintOfRed },
                  }}
                >
                  <SvgIcon
                    viewBox="-4 -4 24 24"
                    sx={{
                      marginRight: "10px",
                      color:
                        currentSection === LenderMarketSections.DESTINATIONS
                          ? COLORS.whiteSmoke
                          : COLORS.white,
                    }}
                  >
                    <ComposabilityIcon />
                  </SvgIcon>
                  {t("lenderMarketDetails.sidebar.destinations")}

                  <Box
                    sx={{
                      display: "flex",
                      padding: "0px 6px",
                      borderRadius: "4px",
                      backgroundColor: COLORS.glitter,
                      marginLeft: "auto",
                    }}
                  >
                    <Typography variant="text4" color={COLORS.ultramarineBlue}>
                      New
                    </Typography>
                  </Box>
                </Button>
              </>
            )}
          </Box>
        )}
      </Box>
    </Box>
  )
}

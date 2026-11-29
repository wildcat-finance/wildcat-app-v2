import * as React from "react"

import {
  Box,
  Button,
  Divider,
  Skeleton,
  SvgIcon,
  Typography,
} from "@mui/material"
import { useParams, useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"

import BorrowAndRepayIcon from "@/assets/icons/borrowAndRepay_icon.svg"
import ComposabilityIcon from "@/assets/icons/composability_icon.svg"
import LenderBorrowerIcon from "@/assets/icons/lenderBorrower_icon.svg"
import MarketEventsIcon from "@/assets/icons/marketEvents_icon.svg"
import StatusAndDetailsIcon from "@/assets/icons/statusAndDetails_icon.svg"
import SummaryIcon from "@/assets/icons/summary_icon.svg"
import TokenWrapIcon from "@/assets/icons/tokenWrap_icon.svg"
import WithdrawalAndRequestsIcon from "@/assets/icons/withdrawalAndRequests_icon.svg"
import { BackButton } from "@/components/BackButton"
import { usePrefetchMarketRecords } from "@/components/PaginatedMarketRecordsTable/hooks/usePrefetchMarketRecords"
import { MenuItemButton } from "@/components/Sidebar/MarketSidebar/style"
import { useGetMarket } from "@/hooks/useGetMarket"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import {
  LenderMarketSections,
  setSection,
} from "@/store/slices/lenderMarketRoutingSlice/lenderMarketRoutingSlice"
import { COLORS } from "@/theme/colors"
import { resolveLenderMarketBackLink } from "@/utils/lenderMarketOrigin"

export const LenderMarketSidebar = () => {
  const { t } = useTranslation()

  const dispatch = useAppDispatch()
  const params = useParams<{ locale: string; address: string }>()
  const searchParams = useSearchParams()

  const marketChainIdRaw = parseInt(searchParams.get("chainId") ?? "", 10)
  const marketChainId = Number.isFinite(marketChainIdRaw)
    ? marketChainIdRaw
    : undefined
  const { data: market } = useGetMarket({
    address: params.address,
    chainId: marketChainId,
  })
  const backLink = resolveLenderMarketBackLink(searchParams.get("from"))
  const prefetchMarketHistory = usePrefetchMarketRecords(market)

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
        <BackButton title={t("nav.backMarkets")} link={backLink} />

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
                {t("marketDetails.lender.sidebar.actions")}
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
              {t("nav.marketStatusDetails")}
            </Button>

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
                {t("common.fields.marketDescription")}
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
                {t("nav.withdrawalRequests")}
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
              {t("marketDetails.lender.sidebar.borrowerProfile")}
            </Button>

            <Button
              variant="text"
              size="medium"
              onMouseEnter={prefetchMarketHistory}
              onFocus={prefetchMarketHistory}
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
              {t("marketDetails.shared.sidebar.marketHistory")}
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
                  {t("marketDetails.lender.sidebar.wrapDebtToken")}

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
                      {t("nav.new")}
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
                  {t("marketDetails.lender.sidebar.destinations")}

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
                      {t("nav.new")}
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

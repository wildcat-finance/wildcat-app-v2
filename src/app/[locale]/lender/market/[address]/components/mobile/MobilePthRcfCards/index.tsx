import * as React from "react"

import { Box, Button, Divider, SvgIcon, Typography } from "@mui/material"
import type { Market, MarketAccount } from "@wildcatfi/wildcat-sdk"
import humanizeDuration from "humanize-duration"
import Link from "next/link"
import { useTranslation } from "react-i18next"

import TelegramIcon from "@/assets/icons/telegram_icon.svg"
import { PeriodicWithdrawalScheduleCard } from "@/components/PeriodicWithdrawalScheduleCard"
import { PeriodicWithdrawalWindowBanner } from "@/components/PeriodicWithdrawalWindowBanner"
import { RevolvingAprCurve } from "@/components/RevolvingAprCurve"
import { EXTERNAL_LINKS } from "@/constants/external-links"
import { useLivePeriodicNowSeconds } from "@/hooks/useLiveNowSeconds"
import { COLORS } from "@/theme/colors"
import { formatTokenWithCommas } from "@/utils/formatters"
import { isRevolvingAprMarket } from "@/utils/marketApr"
import {
  formatCompactDuration,
  isPeriodicWithdrawalWindowClosed,
} from "@/utils/periodicWithdrawalWindow"

import { getMarketActionRows } from "../../MarketActions/transactionRows"

export type MobilePthRcfCardsProps = {
  market: Market
  marketAccount?: MarketAccount
  combinedAvailableText?: string
  onDepositClick?: () => void
  onWithdrawClick?: () => void
  canDeposit?: boolean
  canWithdraw?: boolean
}

const cardSx = {
  display: "flex",
  flexDirection: "column",
  gap: "12px",
  width: "100%",
  boxSizing: "border-box",
  backgroundColor: COLORS.white,
  borderRadius: "14px",
  padding: "16px",
}

const mobileCardActionButtonSx = {
  minWidth: "118px",
  height: "40px",
  padding: "8px 16px",
  borderRadius: "10px",
  flexShrink: 0,
  whiteSpace: "nowrap",
  gap: "6px",
}

/**
 * Mobile Deposit & Withdraw info cards for RCF and PTH markets (Option 2).
 * Includes compact Deposit/Withdraw buttons in the card header while keeping
 * MobileMarketActions sticky bar at the bottom of the screen.
 */
export const MobilePthRcfCards = ({
  market,
  marketAccount,
  combinedAvailableText,
  onDepositClick,
  onWithdrawClick,
  canDeposit = false,
  canWithdraw = false,
}: MobilePthRcfCardsProps) => {
  const { t } = useTranslation()
  const isRevolving = isRevolvingAprMarket(market)
  const isPeriodic = Boolean(market.periodicHooksConfig)
  const nowSec = useLivePeriodicNowSeconds(market)
  const periodicWindowClosed = isPeriodicWithdrawalWindowClosed(market, nowSec)

  if (!isRevolving && !isPeriodic) return null

  const formatDuration = (seconds: number) =>
    humanizeDuration(seconds * 1000, { largest: 1, round: true })

  const { depositRows, withdrawRows } = marketAccount
    ? getMarketActionRows(marketAccount, {
        walletBalance: t(
          "marketDetails.lender.transactions.deposit.rows.walletBalance",
        ),
        minimumDeposit: t(
          "marketDetails.lender.transactions.deposit.rows.minimumDeposit",
        ),
        withdrawalCycle: t(
          "marketDetails.lender.transactions.withdraw.rows.cycle",
        ),
        gracePeriod: t(
          "marketDetails.lender.transactions.withdraw.rows.gracePeriod",
        ),
        schedule: t("marketDetails.lender.transactions.withdraw.rows.schedule"),
        formatScheduleValue: (window, period) =>
          t("marketDetails.lender.transactions.withdraw.rows.scheduleValue", {
            window,
            period,
          }),
        formatAprAfterDepositLabel: (amount, symbol) =>
          t("marketDetails.lender.transactions.deposit.rows.aprAfterDeposit", {
            amount,
            symbol,
          }),
      })
    : {
        depositRows: market.hooksConfig?.minimumDeposit
          ? [
              {
                label: t(
                  "marketDetails.lender.transactions.deposit.rows.minimumDeposit",
                ),
                value: `${formatTokenWithCommas(
                  market.hooksConfig.minimumDeposit,
                )} ${market.underlyingToken.symbol}`,
              },
            ]
          : [],
        withdrawRows: [
          ...(market.periodicHooksConfig?.periodDuration
            ? [
                {
                  label: t(
                    "marketDetails.lender.transactions.withdraw.rows.schedule",
                  ),
                  value: t(
                    "marketDetails.lender.transactions.withdraw.rows.scheduleValue",
                    {
                      window: formatCompactDuration(
                        market.periodicHooksConfig.withdrawalWindowDuration,
                        1,
                      ),
                      period: formatDuration(
                        market.periodicHooksConfig.periodDuration,
                      ),
                    },
                  ),
                },
              ]
            : []),
          {
            label: t(
              "marketDetails.lender.transactions.withdraw.rows.gracePeriod",
            ),
            value: formatDuration(market.delinquencyGracePeriod),
          },
        ],
      }

  const availableToDeposit = marketAccount
    ? formatTokenWithCommas(marketAccount.maximumDeposit)
    : undefined
  const availableToWithdraw =
    combinedAvailableText ??
    (marketAccount
      ? formatTokenWithCommas(marketAccount.marketBalance)
      : undefined)

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: "4px" }}>
      {isRevolving && (
        <Box sx={cardSx}>
          {availableToDeposit !== undefined && (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                  minWidth: 0,
                }}
              >
                <Typography
                  sx={{
                    fontSize: "13px",
                    lineHeight: "20px",
                    fontWeight: 500,
                    color: COLORS.manate,
                  }}
                >
                  {t("marketDetails.lender.transactions.deposit.title")}
                </Typography>
                <Typography
                  sx={{
                    fontSize: "20px",
                    lineHeight: "28px",
                    fontWeight: 500,
                    color: COLORS.blackRock,
                  }}
                >
                  {availableToDeposit} {market.underlyingToken.symbol}
                </Typography>
              </Box>

              {onDepositClick && (
                <Button
                  variant="contained"
                  size="medium"
                  disabled={!canDeposit}
                  onClick={onDepositClick}
                  sx={mobileCardActionButtonSx}
                >
                  <Box component="span" aria-hidden>
                    ↓
                  </Box>
                  {t("marketDetails.lender.transactions.deposit.button")}
                </Button>
              )}
            </Box>
          )}

          <RevolvingAprCurve market={market} />

          {depositRows.length > 0 && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {depositRows.map((row) => (
                <Box
                  key={row.label}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: "13px",
                      lineHeight: "20px",
                      fontWeight: 500,
                      color: COLORS.manate,
                    }}
                  >
                    {row.label}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: "13px",
                      lineHeight: "20px",
                      fontWeight: 500,
                      color: COLORS.blackRock,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {row.value}
                  </Typography>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      )}

      {isPeriodic && (
        <Box sx={cardSx}>
          {availableToWithdraw !== undefined && (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                  minWidth: 0,
                }}
              >
                <Typography
                  sx={{
                    fontSize: "13px",
                    lineHeight: "20px",
                    fontWeight: 500,
                    color: COLORS.manate,
                  }}
                >
                  {t("marketDetails.lender.transactions.withdraw.mobileTitle")}
                </Typography>
                <Typography
                  sx={{
                    fontSize: "20px",
                    lineHeight: "28px",
                    fontWeight: 500,
                    color: COLORS.blackRock,
                  }}
                >
                  {availableToWithdraw} {market.underlyingToken.symbol}
                </Typography>
              </Box>

              {onWithdrawClick && (
                <Button
                  variant="contained"
                  size="medium"
                  disabled={!canWithdraw || periodicWindowClosed}
                  onClick={onWithdrawClick}
                  sx={mobileCardActionButtonSx}
                >
                  <Box component="span" aria-hidden>
                    ↑
                  </Box>
                  {t("marketDetails.lender.transactions.withdraw.button")}
                </Button>
              )}
            </Box>
          )}

          <PeriodicWithdrawalWindowBanner
            market={market}
            openSubtitleMode="nextWindow"
          />

          {periodicWindowClosed && (
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: "8px",
              }}
            >
              <Typography
                sx={{
                  fontSize: "12px",
                  lineHeight: "16px",
                  fontWeight: 600,
                  color: COLORS.blackRock,
                }}
              >
                {t(
                  "marketDetails.lender.transactions.withdraw.periodicWindow.whyClosedTitle",
                )}
              </Typography>
              <Typography
                sx={{
                  fontSize: "12px",
                  lineHeight: "18px",
                  fontWeight: 500,
                  color: COLORS.manate,
                }}
              >
                {t(
                  "marketDetails.lender.transactions.withdraw.periodicWindow.whyClosedBody",
                )}
              </Typography>
              <Button
                component={Link}
                href={EXTERNAL_LINKS.TELEGRAM_BOT}
                target="_blank"
                rel="noopener noreferrer"
                variant="contained"
                size="small"
                sx={{
                  backgroundColor: COLORS.ultramarineBlue,
                  color: COLORS.white,
                  borderRadius: "8px",
                  padding: "6px 14px",
                  fontSize: "12px",
                  lineHeight: "16px",
                  fontWeight: 600,
                  textTransform: "none",
                  boxShadow: "none",
                  gap: "6px",
                  "&:hover": {
                    backgroundColor: COLORS.blueRibbon,
                    boxShadow: "none",
                  },
                }}
              >
                {t(
                  "marketDetails.lender.transactions.withdraw.periodicWindow.remindMeInBot",
                )}
                <SvgIcon
                  aria-hidden="true"
                  sx={{
                    fontSize: "14px",
                    "& path": { fill: COLORS.white },
                  }}
                >
                  <TelegramIcon />
                </SvgIcon>
              </Button>
            </Box>
          )}

          {periodicWindowClosed && (
            <Divider sx={{ borderColor: COLORS.whiteLilac }} />
          )}

          <Box sx={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {withdrawRows.map((row) => (
              <Box
                key={row.label}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <Typography
                  sx={{
                    fontSize: "13px",
                    lineHeight: "20px",
                    fontWeight: 500,
                    color: COLORS.manate,
                  }}
                >
                  {row.label}
                </Typography>
                <Typography
                  sx={{
                    fontSize: "13px",
                    lineHeight: "20px",
                    fontWeight: 500,
                    color: COLORS.blackRock,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {row.value}
                </Typography>
              </Box>
            ))}
          </Box>

          <PeriodicWithdrawalScheduleCard market={market} compact />
        </Box>
      )}
    </Box>
  )
}

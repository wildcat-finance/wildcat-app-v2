import {
  MarketAccount,
  TokenAmount,
  minTokenAmount,
} from "@wildcatfi/wildcat-sdk"
import { BigNumber } from "ethers"
import { formatEther } from "ethers/lib/utils"
import { useAccount } from "wagmi"

import { MARKET_BAR_DATA } from "@/app/[locale]/lender/market/[address]/components/BarCharts/CapacityBarChart/constants"
import { MarketBarChartItem } from "@/components/BarChart/BarItem/interface"
import { useLenderWrappedPositions } from "@/hooks/wrapper/useLenderWrappedPositions"
import { getLenderLoan } from "@/utils/lenderPositions"

const ONE_HUNDRED_E18 = BigNumber.from(10).pow(20)
const getPercentageTokenAmount = (total: TokenAmount, amount: TokenAmount) =>
  total.eq(0)
    ? 0
    : parseFloat(formatEther(amount.raw.mul(ONE_HUNDRED_E18).div(total.raw)))

const getTokenAmountPercentageWidth = (
  total: TokenAmount,
  amount: TokenAmount,
) => `${getPercentageTokenAmount(total, amount)}`

export const useGenerateCapacityBarData = (
  account: MarketAccount,
): {
  [key: string]: MarketBarChartItem & { hide?: boolean }
} => {
  const barData: {
    [key: string]: MarketBarChartItem & { hide?: boolean }
  } = {}
  const { market } = account
  const asset = market.underlyingToken.symbol

  const { address } = useAccount()
  const { positions } = useLenderWrappedPositions(market.chainId, address)
  const lenderLoan = getLenderLoan(account, positions)
  const myLoan = lenderLoan && minTokenAmount(lenderLoan, market.totalSupply)

  const total = market.maxTotalSupply

  const breakdown = market.getTotalDebtBreakdown()

  const colorKey =
    breakdown.status === "healthy" ? "healthyBgColor" : "delinquentBgColor"

  const textColorKey =
    breakdown.status === "healthy" ? "healthyTextColor" : "delinquentTextColor"

  const setBarData = (
    field: keyof typeof MARKET_BAR_DATA,
    value: TokenAmount,
    forceDisplay = false,
  ) => {
    if (value.lte(0) && total.gt(0) && !forceDisplay) return
    const {
      id,
      label,
      [colorKey]: color,
      [textColorKey]: textColor,
    } = MARKET_BAR_DATA[field]
    barData[id] = {
      id,
      label,
      value,
      asset,
      width: getTokenAmountPercentageWidth(total, value),
      color: total.gt(0) ? color : "transparent",
      textColor,
    }
  }

  if (myLoan) {
    setBarData("myLoan", myLoan, market.totalSupply.gt(0))
    setBarData(
      "otherLoans",
      market.totalSupply.satsub(myLoan),
      market.totalSupply.gt(0),
    )
  }
  setBarData("availableToLend", market.maximumDeposit, true)
  setBarData("loaned", market.totalSupply, market.totalSupply.gt(0))

  return barData
}

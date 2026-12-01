// eslint-disable-next-line import/no-extraneous-dependencies
import { fireEvent, render, screen } from "@testing-library/react"
import { DepositStatus, SupportedChainId } from "@wildcatfi/wildcat-sdk"

import { VerificationContext } from "@/providers/lenderVerificationContext"

import { TrendingMarketCard } from "."
import type { TrendingMarketDetailsProps } from "./BorrowerBlock"

jest.mock("next/navigation", () => ({
  usePathname: () => "/lender",
  useRouter: () => ({ push: jest.fn() }),
}))
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
jest.mock("@/assets/icons/popularCard_icon.svg", () => () => null)
jest.mock("@/components/@extended/MarketStatusAndTermChip", () => ({
  MarketStatusAndTermChip: () => null,
}))
jest.mock("@/components/Destinations", () => ({
  ComposableCardFooter: () => null,
}))
jest.mock("@/components/NetworkIcon", () => ({ NetworkIcon: () => null }))
jest.mock("@/hooks/useMobileResolution", () => ({
  useMobileResolution: () => false,
}))
const mockDispatch = jest.fn()
jest.mock("@/store/hooks", () => ({ useAppDispatch: () => mockDispatch }))

const market = {
  variant: "popular" as const,
  value: "3",
  marketName: "Gated market",
  marketAddress: "0x1111111111111111111111111111111111111111",
  chainId: SupportedChainId.Sepolia,
  borrowerName: "Borrower",
  borrowerAddress: "0x2222222222222222222222222222222222222222",
  asset: "USDC",
  apr: 800,
  supplied: "25",
  capacity: "100",
  suppliedPct: 25,
  status: {} as TrendingMarketDetailsProps["status"],
  termLabel: "Open Term",
  isMobile: false,
}

it("keeps the market name navigable while trending cards prompt for verification", () => {
  const { rerender } = render(
    <VerificationContext.Provider value="notStarted">
      <TrendingMarketCard
        {...market}
        verifiedOnly
        depositStatus={DepositStatus.RequiresAccess}
      />
    </VerificationContext.Provider>,
  )
  const href = screen
    .getByRole<HTMLAnchorElement>("link", { name: market.marketName })
    .getAttribute("href")
  expect(href).toContain(market.marketAddress)
  fireEvent.click(
    screen.getByRole("button", { name: /lender.kyc.markets.getVerified/ }),
  )
  expect(mockDispatch).toHaveBeenCalledTimes(1)

  rerender(
    <VerificationContext.Provider value="pending">
      <TrendingMarketCard
        {...market}
        verifiedOnly
        depositStatus={DepositStatus.RequiresAccess}
      />
    </VerificationContext.Provider>,
  )
  expect(screen.getByText("lender.kyc.markets.inProgress")).toBeTruthy()
  expect(screen.queryByRole("button")).toBeNull()

  rerender(
    <TrendingMarketCard
      {...market}
      verifiedOnly
      depositStatus={DepositStatus.Ready}
      isMobile
    />,
  )
  expect(
    screen
      .getByRole<HTMLAnchorElement>("link", { name: /common.labels.deposit/ })
      .getAttribute("href"),
  ).toBe(href)

  rerender(
    <TrendingMarketCard {...market} depositStatus={DepositStatus.Ready} />,
  )
  expect(
    screen
      .getByRole<HTMLAnchorElement>("link", { name: /common.labels.deposit/ })
      .getAttribute("href"),
  ).toBe(href)
})

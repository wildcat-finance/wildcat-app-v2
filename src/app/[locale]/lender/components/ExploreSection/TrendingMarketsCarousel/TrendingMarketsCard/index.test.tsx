// eslint-disable-next-line import/no-extraneous-dependencies
import { render, screen } from "@testing-library/react"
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

it("keeps the market name navigable while showing a disabled verification action on trending cards", () => {
  const { rerender } = render(
    <VerificationContext.Provider value="pending">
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
  expect(
    screen.getByRole<HTMLButtonElement>("button", {
      name: /common.kyc.shortPending/,
    }).disabled,
  ).toBe(true)

  rerender(
    <TrendingMarketCard
      {...market}
      verifiedOnly
      depositStatus={DepositStatus.Ready}
      isMobile
    />,
  )
  expect(
    screen.getByRole<HTMLButtonElement>("button", {
      name: /common.labels.deposit/,
    }).disabled,
  ).toBe(true)

  rerender(
    <TrendingMarketCard {...market} depositStatus={DepositStatus.Ready} />,
  )
  expect(
    screen
      .getByRole<HTMLAnchorElement>("link", { name: /common.labels.deposit/ })
      .getAttribute("href"),
  ).toBe(href)
})

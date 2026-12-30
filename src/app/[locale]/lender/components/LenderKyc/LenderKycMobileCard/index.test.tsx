/* eslint-disable import/no-extraneous-dependencies */
import { render, screen } from "@testing-library/react"

import { LenderKycMobileCard } from "."

jest.mock(
  "../../../../../../assets/icons/verificationLoader_icon.svg?url",
  () => ({}),
  { virtual: true },
)
jest.mock(
  "../../../../../../assets/icons/verificationLoaderLarge_icon.svg?url",
  () => ({}),
  { virtual: true },
)
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
jest.mock("@/components/VerifiedOnly", () => ({
  useOpenVerificationDialog: () => jest.fn(),
}))

it.each([
  [
    true,
    "lenderKyc.marketPage.bannerTitle",
    "lenderKyc.marketPage.bannerDescription",
  ],
  [false, "lenderKyc.sidebar.title", "lenderKyc.sidebar.description"],
] as const)(
  "uses the right mobile market copy (verifiedOnly=%s)",
  (verifiedOnly, title, description) => {
    render(
      <LenderKycMobileCard
        state="notStarted"
        placement="sticky"
        verifiedOnly={verifiedOnly}
      />,
    )

    expect(screen.getByText(title)).toBeTruthy()
    expect(screen.getByText(description)).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "lenderKyc.sidebar.button" }),
    ).toBeTruthy()
  },
)

// eslint-disable-next-line import/no-extraneous-dependencies
import { createEvent, fireEvent, render, screen } from "@testing-library/react"

import { LenderMarketAction } from "@/utils/marketOnboarding"

import { VerificationActionButton } from "."

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
jest.mock("@/store/hooks", () => ({ useAppDispatch: () => jest.fn() }))

it("keeps the verification action inert inside a navigable market row", () => {
  const navigate = jest.fn()
  render(
    <a href="#market" onClick={navigate} onAuxClick={navigate}>
      Market
      <VerificationActionButton
        action={LenderMarketAction.VerificationInProgress}
      />
    </a>,
  )

  const button = screen.getByRole<HTMLButtonElement>("button", {
    name: "lender.kyc.markets.inProgress",
  })
  expect(button.disabled).toBe(true)
  const wrapper = button.parentElement!
  const click = createEvent.click(wrapper)
  fireEvent(wrapper, click)
  const middleClick = new MouseEvent("auxclick", {
    bubbles: true,
    cancelable: true,
    button: 1,
  })
  fireEvent(wrapper, middleClick)
  expect(click.defaultPrevented).toBe(true)
  expect(middleClick.defaultPrevented).toBe(true)
  expect(navigate).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole("link"))
  expect(navigate).toHaveBeenCalledTimes(1)
})

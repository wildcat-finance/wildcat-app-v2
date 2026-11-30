// eslint-disable-next-line import/no-extraneous-dependencies
import { createEvent, fireEvent, render, screen } from "@testing-library/react"
import { DepositStatus } from "@wildcatfi/wildcat-sdk"

import { VerificationContext } from "@/providers/lenderVerificationContext"

import { VerifiedMarketAction } from "."

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

it("keeps the verification action inert inside a navigable market row", () => {
  const navigate = jest.fn()
  render(
    <VerificationContext.Provider value="pending">
      <a href="#market" onClick={navigate} onAuxClick={navigate}>
        Market
        <VerifiedMarketAction depositStatus={DepositStatus.RequiresAccess} />
      </a>
    </VerificationContext.Provider>,
  )

  const button = screen.getByRole<HTMLButtonElement>("button", {
    name: "common.kyc.shortPending",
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

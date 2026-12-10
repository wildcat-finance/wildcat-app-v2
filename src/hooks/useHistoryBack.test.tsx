/* eslint-disable import/no-extraneous-dependencies */
import { renderHook } from "@testing-library/react"

import { useHistoryBack, useTrackInAppHistory } from "./useHistoryBack"

const mockRouter = { back: jest.fn(), replace: jest.fn() }
jest.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => window.location.pathname,
}))

const list = "/lender/all-markets"
const profile = "/lender/profile/0x0000000000000000000000000000000000000001"
const mount = () =>
  renderHook(() => {
    useTrackInAppHistory()
    return useHistoryBack("/lender")
  })

beforeEach(() => {
  jest.clearAllMocks()
  window.history.replaceState({}, "", list)
})

it("returns to the listing when reopening a profile after browser Back", async () => {
  const { history } = window
  const { result, rerender } = mount()
  history.pushState({}, "", profile)
  rerender()
  const historyLength = history.length
  const popped = new Promise<void>((resolve) => {
    window.addEventListener("popstate", () => resolve(), { once: true })
  })
  history.back()
  await popped
  rerender()
  expect(window.location.pathname).toBe(list)

  history.pushState({}, "", profile)
  rerender()
  expect(history.length).toBe(historyLength)
  result.current()
  expect(mockRouter.back).toHaveBeenCalledTimes(1)
})

it("keeps the fallback for a direct visit and preserves the router's state on replace", () => {
  const { result, rerender } = mount()
  window.history.replaceState({ route: "profile" }, "", profile)
  rerender()
  result.current()
  expect(window.history.state.route).toBe("profile")
  expect(mockRouter.replace).toHaveBeenCalledWith("/lender")
  expect(mockRouter.back).not.toHaveBeenCalled()
})

it("uses the browser's back entry when the Navigation API is available", () => {
  Object.defineProperty(window, "navigation", {
    configurable: true,
    value: { canGoBack: true },
  })
  try {
    const { result } = mount()
    result.current()
    expect(mockRouter.back).toHaveBeenCalledTimes(1)
  } finally {
    Reflect.deleteProperty(window, "navigation")
  }
})

/* eslint-disable import/no-extraneous-dependencies */
import { fireEvent, render, screen } from "@testing-library/react"

import EditProfile from "@/app/[locale]/borrower/profile/edit/page"
import { ROUTES } from "@/routes"

import { RedirectsProvider } from "."

const address = "0x0000000000000000000000000000000000000001"
let mockAddress: string | undefined
let mockPathname: string
const mockRouter = { back: jest.fn(), replace: jest.fn(), push: jest.fn() }

jest.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPathname,
  useSelectedLayoutSegments: () => [],
}))
jest.mock("wagmi", () => ({
  useAccount: () => ({ address: mockAddress }),
  useSwitchChain: () => ({}),
}))
jest.mock("@safe-global/safe-apps-react-sdk", () => ({
  useSafeAppsSDK: () => ({ connected: false, safe: undefined }),
}))
jest.mock("@/store/hooks", () => ({ useAppDispatch: () => jest.fn() }))
jest.mock("@/store/slices/selectedNetworkSlice/selectedNetworkSlice", () => ({
  setSelectedNetwork: jest.fn(),
}))
jest.mock("@/config/query-keys", () => ({ QueryKeys: {} }))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: () => ({ chainId: 1 }),
  useIsSelectedNetworkRehydrated: () => true,
}))
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ isSuccess: true, data: { isSigned: true } }),
}))
jest.mock(
  "@/app/[locale]/borrower/profile/edit/components/EditProfileForm",
  () => ({
    __esModule: true,
    default: ({
      onCancel,
      afterSubmit,
    }: {
      onCancel: () => void
      afterSubmit: () => void
    }) => (
      <>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" onClick={afterSubmit}>
          Save
        </button>
      </>
    ),
  }),
)

beforeEach(() => {
  jest.clearAllMocks()
  mockAddress = undefined
  window.history.replaceState(null, "", "/")
})

it("gates borrower profile addresses and keeps lender profile links public", () => {
  mockPathname = `${ROUTES.lender.profile}/${address}`
  const view = render(<RedirectsProvider />)
  expect(mockRouter.push).not.toHaveBeenCalled()

  mockPathname = `${ROUTES.borrower.profile}/${address}`
  view.rerender(<RedirectsProvider />)
  expect(mockRouter.push).toHaveBeenCalledWith("/")
})

it.each([ROUTES.borrower.profile, ROUTES.lender.profile])(
  "returns an editor opened from %s through the existing history entry",
  (profile) => {
    mockAddress = address
    mockPathname = profile
    const view = render(<RedirectsProvider />)
    mockPathname = ROUTES.borrower.editProfile
    window.history.pushState({}, "", mockPathname)
    view.rerender(
      <RedirectsProvider>
        <EditProfile />
      </RedirectsProvider>,
    )

    fireEvent.click(screen.getByText("Save"))
    expect(mockRouter.back).toHaveBeenCalledTimes(1)
    expect(mockRouter.replace).not.toHaveBeenCalled()
  },
)

it.each(["Save", "Cancel"])(
  "%s returns a direct editor visit to the borrower profile",
  (action) => {
    mockAddress = address
    mockPathname = ROUTES.borrower.editProfile
    window.history.pushState({}, "", mockPathname)
    render(
      <RedirectsProvider>
        <EditProfile />
      </RedirectsProvider>,
    )

    fireEvent.click(screen.getByText(action))
    expect(mockRouter.replace).toHaveBeenCalledWith(ROUTES.borrower.profile)
    expect(mockRouter.back).not.toHaveBeenCalled()
  },
)

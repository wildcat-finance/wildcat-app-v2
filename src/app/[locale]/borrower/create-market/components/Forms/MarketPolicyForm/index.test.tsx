/* eslint-disable import/no-extraneous-dependencies */
import "@testing-library/jest-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useForm } from "react-hook-form"

import type { MarketValidationSchemaType } from "@/app/[locale]/borrower/create-market/validation/validationSchema"
import { initTestEnglishTranslations } from "@/locales/testEnglishTranslations"

import { MarketPolicyForm } from "."

const mockMulticall = jest.fn()
const mockDispatch = jest.fn()
jest.mock("@/assets/icons/arrowLeft_icon.svg", () => ({
  __esModule: true,
  default: () => null,
}))
jest.mock("@/hooks/useEthersSigner", () => ({
  useEthersProvider: () => ({
    publicClient: {
      getBlockNumber: async () => 5n,
      multicall: (request: { contracts: { functionName: string }[] }) =>
        request.contracts[0]?.functionName === "slotReclamationEnabled"
          ? Promise.resolve([true, 0n])
          : mockMulticall(request),
    },
  }),
}))
jest.mock("@/hooks/useSelectedNetwork", () => ({
  useSelectedNetwork: () => ({ chainId: 11155111 }),
}))
jest.mock("wagmi", () => ({
  useAccount: () => ({ address: "0x0000000000000000000000000000000000000001" }),
}))
jest.mock("@/store/hooks", () => ({ useAppDispatch: () => mockDispatch }))
jest.mock("next/navigation", () => ({ useRouter: () => ({}) }))
jest.mock("@/lib/kyc/policyCatalog", () => ({
  ...jest.requireActual("@/lib/kyc/policyCatalog"),
  readAttachableKycPolicies: async () => [
    {
      address: "0x0000000000000000000000000000000000000002",
      name: "Global Verified",
      banks: [],
    },
  ],
}))

beforeAll(initTestEnglishTranslations)

function NewMarketPolicy() {
  const form = useForm<MarketValidationSchemaType>({
    defaultValues: {
      policy: "createNewPolicy",
      policyName: "Demo",
      implementationType: "standard",
      marketType: "standard",
      accessControl: "manualApproval",
    },
  })
  return (
    <MarketPolicyForm
      form={form}
      maxFixedTermDays={730}
      policyOptions={[
        { value: "createNewPolicy", id: "new", label: "New policy" },
      ]}
    />
  )
}

async function renderPolicy(
  allowance: number,
  used: number,
  factoryApproved = true,
) {
  mockMulticall.mockResolvedValue([allowance, used, factoryApproved])
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <NewMarketPolicy />
    </QueryClientProvider>,
  )
  await waitFor(() => expect(client.isFetching()).toBe(0))
  return client
}

function openAccessControl() {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Access Control" }))
}

async function chooseAccessControl(name: string) {
  openAccessControl()
  fireEvent.click(await screen.findByRole("option", { name }))
}

async function openPolicies() {
  fireEvent.mouseDown(
    await screen.findByRole("combobox", { name: /KYC policies/i }),
  )
  return screen.findByRole("option", { name: /Global Verified/ })
}

function closePolicies() {
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" })
}
it("hides KYC when the borrower has no allowance, even if old slots are still in use", async () => {
  await renderPolicy(0, 2)
  openAccessControl()
  expect(screen.queryByRole("option", { name: "KYC policies" })).toBeNull()
})

it("lets a borrower with a full allowance view policies or continue with a different access control", async () => {
  await renderPolicy(2, 2)
  await chooseAccessControl("KYC policies")
  expect(await openPolicies()).toHaveAttribute("aria-disabled", "true")
  closePolicies()
  expect(screen.getByRole("status")).toHaveTextContent("2 in use, 2 allowed")
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()

  await chooseAccessControl("Borrower Operated Allowlist")
  expect(screen.getByRole("button", { name: "Next" })).toBeEnabled()
})

it("preserves selected policies while the allowance is exhausted and enables them when a slot opens", async () => {
  const client = await renderPolicy(2, 1)
  await chooseAccessControl("KYC policies")
  fireEvent.click(await openPolicies())
  closePolicies()
  const next = screen.getByRole("button", { name: "Next" })
  expect(next).toBeEnabled()

  mockMulticall.mockResolvedValue([1, 2, true])
  await act(async () => {
    await client.refetchQueries({ type: "active" })
  })
  await waitFor(() => expect(next).toBeDisabled())
  let policy = await openPolicies()
  expect(policy).toHaveAttribute("aria-selected", "true")
  expect(policy).toHaveAttribute("aria-disabled", "true")
  closePolicies()
  expect(screen.getByRole("status")).toHaveTextContent("2 in use, 1 allowed")

  mockMulticall.mockResolvedValue([3, 2, true])
  await act(async () => {
    await client.refetchQueries({ type: "active" })
  })
  await waitFor(() => expect(next).toBeEnabled())
  policy = await openPolicies()
  expect(policy).not.toHaveAttribute("aria-disabled", "true")
  expect(policy).toHaveAttribute("aria-selected", "true")
})

it("explains an unapproved factory even when the borrower has an unused slot", async () => {
  await renderPolicy(2, 1, false)
  await chooseAccessControl("KYC policies")
  expect(await openPolicies()).toHaveAttribute("aria-disabled", "true")
  closePolicies()
  expect(screen.getByRole("status")).toHaveTextContent(
    "The selected market factory is not approved for KYC.",
  )
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()
})

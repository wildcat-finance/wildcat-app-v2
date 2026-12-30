/* eslint-disable import/no-extraneous-dependencies */
import type { PropsWithChildren } from "react"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"

import { QueryKeys } from "@/config/query-keys"
import { EXTERNAL_LINKS } from "@/constants/external-links"
import { lenderKycApi } from "@/lib/lenderKyc/apiClient"

import { useLenderKycDialogState } from "./useLenderKycDialogState"

const chainId = 11155111
const mockSignMessage = jest.fn(async () => ({
  signature: "0x01",
  timeSigned: Date.now(),
}))

jest.mock("viem", () => jest.requireActual("ethers").utils)
jest.mock("wagmi", () => ({}))
jest.mock("@/hooks/useSelectedNetwork", () => ({}))
jest.mock("@/hooks/useWagmiHydrated", () => ({}))
jest.mock("@/hooks/useNetworkGate", () => ({}))
jest.mock("@/hooks/useCurrentNetwork", () => ({}))
jest.mock("@/hooks/useEthersSigner", () => ({
  useEthersSigner: () => ({ chainId }),
}))
jest.mock("@/hooks/useSafeMessageSigning", () => ({
  useSafeMessageSigning: () => ({
    safeConnected: false,
    getPendingForFlow: () => [],
    signMessage: mockSignMessage,
    markSubmitting: jest.fn(),
    markCompleted: jest.fn(),
  }),
}))

const address = "0x0000000000000000000000000000000000000001"
const statusKey = QueryKeys.LenderKyc.GET_WALLET_STATUS(chainId, address)
const terms = {
  version: "v1",
  label: "v1",
  plaintextSha256: "a".repeat(64),
  effectiveDate: "2026-12-01",
}
const updated = { ...terms, version: "v2", plaintextSha256: "b".repeat(64) }
const updatedText = { ...updated, plaintext: "Updated terms" }
const signed = {
  hasSigned: true,
  hasSavedRecord: false,
  acceptedTerms: terms,
  currentTerms: terms,
}

let queries: QueryClient

beforeEach(() => {
  queries = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: false } },
  })
  jest.spyOn(lenderKycApi, "getWalletStatus").mockResolvedValue(signed)
  jest.spyOn(lenderKycApi, "getCurrentTerms").mockResolvedValue({
    ...terms,
    plaintext: "Original terms",
  })
  jest.spyOn(window, "open").mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  queries.clear()
  mockSignMessage.mockClear()
  jest.restoreAllMocks()
})

const openDialog = async () => {
  const { result } = renderHook(
    () => useLenderKycDialogState({ open: true, address, chainId }),
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={queries}>{children}</QueryClientProvider>
      ),
    },
  )
  await waitFor(() => expect(result.current.isLoading).toBe(false))
  return result
}

it("continues without writing another signature until the lender edits", async () => {
  const issue = jest.spyOn(lenderKycApi, "issueNonce")
  const submit = jest.spyOn(lenderKycApi, "submitDetails")
  const confirm = jest.spyOn(lenderKycApi, "confirmOwnership")
  const result = await openDialog()
  expect(result.current.lastOutcome).toBe("skipped")
  result.current.continueToSoma()
  expect(window.open).toHaveBeenCalledWith(
    EXTERNAL_LINKS.SOMA_FINANCE,
    "_blank",
    "noopener,noreferrer",
  )
  expect(issue).not.toHaveBeenCalled()
  expect(submit).not.toHaveBeenCalled()
  expect(confirm).not.toHaveBeenCalled()
  expect(mockSignMessage).not.toHaveBeenCalled()

  act(() => {
    result.current.startEditing()
    result.current.updateField("companyName", "Example")
  })
  expect(result.current.canContinue).toBe(false)
  expect(result.current.canSign).toBe(true)
})

it.each([
  { currentTerms: terms, acceptsTerms: false },
  { currentTerms: updated, acceptsTerms: true },
])(
  "requires ownership to load saved details with $currentTerms.version",
  async ({ currentTerms, acceptsTerms }) => {
    jest.mocked(lenderKycApi.getWalletStatus).mockResolvedValue({
      ...signed,
      hasSavedRecord: true,
      currentTerms,
    })
    jest.mocked(lenderKycApi.getCurrentTerms).mockResolvedValue({
      ...currentTerms,
      plaintext: "Current terms",
    })
    jest.spyOn(lenderKycApi, "issueNonce").mockResolvedValue({
      nonce: "test-nonce",
      secret: "test-secret",
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      terms: currentTerms,
    })
    const profile = {
      details: {
        fullName: "Jane Doe",
        email: "",
        companyName: "",
        lenderTypes: [],
      },
      savedAt: new Date().toISOString(),
    }
    const confirm = jest
      .spyOn(lenderKycApi, "confirmOwnership")
      .mockResolvedValue(profile)
    const result = await openDialog()
    expect(result.current.isReturningLocked).toBe(true)
    expect(result.current.canContinue).toBe(false)
    expect(result.current.canSign).toBe(true)
    await act(async () => result.current.sign())
    expect(mockSignMessage).toHaveBeenCalledTimes(1)
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ address, chainId }),
      acceptsTerms,
    )
    expect(result.current.details).toEqual(profile.details)
    expect(result.current.canContinue).toBe(true)
  },
)

it("checks the current version on open even with a fresh cached acceptance", async () => {
  queries.setQueryData(statusKey, signed)
  queries.setQueryData(QueryKeys.LenderKyc.GET_CURRENT_TERMS(), {
    ...terms,
    plaintext: "Cached terms",
  })
  jest.mocked(lenderKycApi.getWalletStatus).mockResolvedValue({
    ...signed,
    currentTerms: updated,
  })
  jest.mocked(lenderKycApi.getCurrentTerms).mockResolvedValue(updatedText)
  const result = await openDialog()
  expect(lenderKycApi.getWalletStatus).toHaveBeenCalledWith(address, chainId)
  expect(lenderKycApi.getCurrentTerms).toHaveBeenCalled()
  expect(result.current.termsAccepted).toBe(false)
  expect(result.current.canSign).toBe(false)
  expect(result.current.canContinue).toBe(false)
})

it("withdraws the shortcut if a new terms version arrives while open", async () => {
  const result = await openDialog()
  expect(result.current.canContinue).toBe(true)
  jest.mocked(lenderKycApi.getCurrentTerms).mockResolvedValue(updatedText)
  jest.mocked(lenderKycApi.getWalletStatus).mockResolvedValue({
    ...signed,
    currentTerms: updated,
  })
  act(() => {
    queries.setQueryData(statusKey, { ...signed, currentTerms: updated })
  })
  await waitFor(() => expect(result.current.canContinue).toBe(false))
  expect(result.current.termsAccepted).toBe(false)
  expect(result.current.fieldsReadOnly).toBe(false)
  result.current.continueToSoma()
  expect(window.open).not.toHaveBeenCalled()
  await waitFor(() =>
    expect(result.current.termsQuery.data?.version).toBe("v2"),
  )
})

it("does not restore a cached acceptance when the terms text has moved on", async () => {
  jest.mocked(lenderKycApi.getCurrentTerms).mockResolvedValue(updatedText)
  const result = await openDialog()
  expect(result.current.canContinue).toBe(false)
  expect(result.current.termsAccepted).toBe(false)
  act(() => result.current.setTermsAccepted(true))
  expect(result.current.canSign).toBe(false)
})

/* eslint-disable import/no-extraneous-dependencies */
import { PropsWithChildren } from "react"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"

import { useMarketSummary } from "./useMarketSummary"

const address = "0x0000000000000000000000000000000000000002"
const summary = { description: "Market terms" }
const fetchMock = jest.fn()
const originalFetch = global.fetch

describe("useMarketSummary", () => {
  let client: QueryClient
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const mount = () =>
    renderHook(() => useMarketSummary(address, 1), { wrapper })

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    global.fetch = fetchMock.mockReset()
  })
  afterEach(() => {
    cleanup()
    client.clear()
    global.fetch = originalFetch
  })

  it("treats a missing description as a successful read", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404 })
    const { result } = mount()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeUndefined()
  })

  it.each(["server", "network"])(
    "keeps the cached description after a %s error",
    async (failure) => {
      fetchMock.mockResolvedValueOnce({ ok: true, json: async () => summary })
      const { result } = mount()
      await waitFor(() => expect(result.current.data).toEqual(summary))

      if (failure === "server")
        fetchMock.mockResolvedValueOnce({ ok: false, status: 503 })
      else fetchMock.mockRejectedValueOnce(new TypeError("Network unavailable"))
      await act(async () => {
        const refreshed = await result.current.refetch()
        expect(refreshed.isRefetchError).toBe(true)
        expect(refreshed.data).toEqual(summary)
      })
    },
  )

  it("retries an initial server error when the page reopens", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, json: async () => summary })
    const first = mount()
    await waitFor(() => expect(first.result.current.isError).toBe(true))
    first.unmount()

    const next = mount()
    await waitFor(() => expect(next.result.current.data).toEqual(summary))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

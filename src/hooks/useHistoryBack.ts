import { useCallback, useEffect, useRef } from "react"

import { usePathname, useRouter } from "next/navigation"

const IN_APP_HISTORY_KEY = "reachedInApp"

let hasNavigatedInApp = false

export const useTrackInAppHistory = () => {
  const pathname = usePathname()
  const entryRef = useRef<{ reachedInApp: boolean; length: number } | null>(
    null,
  )

  useEffect(() => {
    const { history } = window
    const stored = history.state?.[IN_APP_HISTORY_KEY]
    const previous = entryRef.current
    let reachedInApp: boolean
    if (typeof stored === "boolean") {
      reachedInApp = stored
    } else {
      const isPush = !!previous && history.length > previous.length
      reachedInApp = isPush || (previous?.reachedInApp ?? false)
      if (isPush) hasNavigatedInApp = true
      history.replaceState(
        { ...history.state, [IN_APP_HISTORY_KEY]: reachedInApp },
        "",
      )
    }
    entryRef.current = { reachedInApp, length: history.length }
  }, [pathname])
}

export const useHistoryBack = (fallback: string) => {
  const router = useRouter()

  return useCallback(() => {
    const reachedInApp = window.history.state?.[IN_APP_HISTORY_KEY]
    const canGoBack =
      typeof reachedInApp === "boolean" ? reachedInApp : hasNavigatedInApp
    if (canGoBack) {
      router.back()
    } else {
      router.replace(fallback)
    }
  }, [router, fallback])
}

import { useCallback, useEffect } from "react"

import { useRouter } from "next/navigation"

const IN_APP_HISTORY_KEY = "reachedInApp"

const getNavigation = () =>
  (window as Window & { navigation?: { canGoBack: boolean } }).navigation

export const useTrackInAppHistory = () => {
  useEffect(() => {
    if (getNavigation()) return undefined

    // Older wallet browsers don't expose the current history index. A push
    // after Back can discard a forward entry without changing history.length.
    const { history } = window
    const push = history.pushState
    const replace = history.replaceState
    const pushState: History["pushState"] = (state, title, url) =>
      push.call(history, { ...state, [IN_APP_HISTORY_KEY]: true }, title, url)
    const replaceState: History["replaceState"] = (state, title, url) =>
      replace.call(
        history,
        {
          ...state,
          [IN_APP_HISTORY_KEY]: history.state?.[IN_APP_HISTORY_KEY] === true,
        },
        title,
        url,
      )

    history.pushState = pushState
    history.replaceState = replaceState
    return () => {
      if (history.pushState === pushState) history.pushState = push
      if (history.replaceState === replaceState) history.replaceState = replace
    }
  }, [])
}

export const useHistoryBack = (fallback: string) => {
  const router = useRouter()

  return useCallback(() => {
    const canGoBack =
      getNavigation()?.canGoBack ?? window.history.state?.[IN_APP_HISTORY_KEY]
    if (canGoBack) {
      router.back()
    } else {
      router.replace(fallback)
    }
  }, [router, fallback])
}

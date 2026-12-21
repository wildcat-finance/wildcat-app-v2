import { useEffect, useRef } from "react"

export function useIframeHeight<T extends HTMLElement = HTMLDivElement>(
  id?: string,
) {
  const ref = useRef<T>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || window.parent === window) return

    let rafId: number | null = null

    const send = () => {
      rafId = null
      const h = el.offsetHeight
      if (h > 0)
        window.parent.postMessage({ type: "iframe-height", id, height: h }, "*")
    }

    const sendAfterPaint = () => {
      if (rafId !== null) return
      rafId = requestAnimationFrame(send)
    }

    const ro = new ResizeObserver(sendAfterPaint)
    ro.observe(el)

    window.addEventListener("load", sendAfterPaint)

    // eslint-disable-next-line consistent-return
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      ro.disconnect()
      window.removeEventListener("load", sendAfterPaint)
    }
  }, [id])

  return ref
}

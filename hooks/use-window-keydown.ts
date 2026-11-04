import { useEffect, useEffectEvent } from "react"

/**
 * Attaches a single `window` `keydown` listener for the lifetime of the
 * component. The latest `handler` is always the one invoked, so callers can
 * close over fresh state without the listener being removed and re-added.
 *
 * @param handler - Called for every `keydown` event on `window`.
 */
export function useWindowKeydown(handler: (event: KeyboardEvent) => void) {
  const onKeyDown = useEffectEvent(handler)

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event)
    window.addEventListener("keydown", listener)
    return () => window.removeEventListener("keydown", listener)
  }, [])
}

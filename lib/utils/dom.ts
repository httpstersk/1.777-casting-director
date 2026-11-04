import { isAllowedRemoteMediaUrl } from "@/lib/pipeline/media-security"

/**
 * Returns true when a document-level key event is a bare, non-repeating key
 * press outside an editable field (eligible for single-key shortcuts).
 *
 * @param event - Document-level `keydown` event.
 * @returns True if the event should be treated as a global shortcut.
 */
export function isGlobalShortcutEvent(event: KeyboardEvent): boolean {
  return (
    !event.altKey &&
    !event.ctrlKey &&
    !event.defaultPrevented &&
    !event.metaKey &&
    !event.repeat &&
    !isTypingTarget(event.target)
  )
}

/**
 * Returns true when `src` is safe to render as an `<img>`/`<video>` source:
 * the app's own `/generated/...` media, an in-memory `data:` URI, or an
 * `https:` URL on an allowlisted fal host.
 *
 * Mirrors the server-side SSRF allowlist (`assertAllowedRemoteMediaUrl`) on
 * the client, so a malformed or unexpected media URL can never reach the DOM
 * even transiently during generation.
 *
 * @param src - Candidate `<img>`/`<video>` source.
 * @returns True when `src` may be rendered.
 */
export function isSafeMediaSrc(src: string): boolean {
  if (src.startsWith("/generated/")) return true
  if (src.startsWith("data:image/") || src.startsWith("data:video/")) {
    return true
  }
  return isAllowedRemoteMediaUrl(src)
}

/**
 * Returns true when a keyboard event target is an editable field, so global
 * single-key shortcuts never hijack typing.
 *
 * @param target - `KeyboardEvent.target` of a document-level key event.
 * @returns True for inputs, textareas, selects, and content-editable elements.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "SELECT" ||
    target.tagName === "TEXTAREA"
  )
}

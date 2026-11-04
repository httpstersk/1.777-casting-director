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

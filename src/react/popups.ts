/**
 * A view inside a dialog of another library (Base UI, Radix): one Escape would close the popup of
 * the view and the dialog around it, as such a dialog doesn't look at `defaultPrevented`.
 */

/** What that dialog says when it is about to close, as Base UI's `onOpenChange` gives it. */
export interface DismissDetails {
  reason: string
  /** The key press or click that asks. */
  event: Event
  cancel: () => void
  /** Base UI otherwise stops the event, which the popup has yet to hear. */
  allowPropagation: () => void
}

/**
 * A popup, menu, sheet or dialog of UI SDK that is open. The backdrop of a sheet opens a moment
 * before it does.
 */
const OPEN = [
  '[data-slot$="-content"]:popover-open',
  '[data-slot$="-backdrop"]:popover-open',
  'dialog[data-slot$="-content"][open]',
].join(", ")

/** The key presses a popup has had: one is asked about more than once. */
const taken = new WeakSet<Event>()

/**
 * Whether the Escape closing a dialog belongs to a popup open inside it; the dialog is then kept:
 * `onOpenChange={(open, details) => { if (!keepsEscape(details)) setOpen(open) }}`.
 */
export function keepsEscape(
  details: DismissDetails,
  page: Pick<Document, "querySelector"> = document,
): boolean {
  const { reason, event } = details
  if (reason !== "escape-key") return false
  // Taken by a popup still open, by one that has closed on it already, or by what else prevents it.
  if (!taken.has(event) && !event.defaultPrevented && !page.querySelector(OPEN)) return false
  taken.add(event)
  details.cancel()
  details.allowPropagation()
  return true
}

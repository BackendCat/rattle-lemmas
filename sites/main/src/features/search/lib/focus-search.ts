export const SEARCH_INPUT_ID = "lemma-search"

// Brings the reader back to the field. Focus comes first and in the same tap:
// a phone opens its keyboard only then.
export function focusSearch(behavior: ScrollBehavior = "auto") {
  document.getElementById(SEARCH_INPUT_ID)?.focus({ preventScroll: true })
  window.scrollTo({ top: 0, behavior })
}

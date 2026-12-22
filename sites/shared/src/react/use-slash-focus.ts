import { useEffect } from "react"
import type { RefObject } from "react"

// "/" focuses the page's search field unless the reader is already typing.
export function useSlashFocus(inputRef: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    function handleSlash(event: KeyboardEvent) {
      if (event.key !== "/" || isEditing(event.target)) return
      event.preventDefault()
      inputRef.current?.focus()
      inputRef.current?.select()
    }
    document.addEventListener("keydown", handleSlash)
    return () => document.removeEventListener("keydown", handleSlash)
  }, [inputRef])
}

function isEditing(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  )
}

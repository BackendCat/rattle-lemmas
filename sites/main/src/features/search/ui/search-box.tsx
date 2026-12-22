import { TEST_ID } from "@site/shared/config"
import { useSlashFocus } from "@site/shared/react"
import type { QueryMode } from "@site/shared/search"
import { SearchIcon, XIcon } from "lucide-react"
import { useEffect, useRef } from "react"
import type { KeyboardEvent } from "react"

import { cn } from "@/shared/lib/utils"

import { MODE_COPY } from "../config/mode-copy"

export const SEARCH_INPUT_ID = "lemma-search"

export const SearchBoxSize = {
  LARGE: "large",
  COMPACT: "compact",
} as const
export type SearchBoxSize = (typeof SearchBoxSize)[keyof typeof SearchBoxSize]

// Desktop pointers get the field focused on arrival; phones keep the
// keyboard closed until the reader taps.
const FINE_POINTER = "(pointer: fine)"

type SearchBoxProps = {
  text: string
  mode: QueryMode
  size: SearchBoxSize
  onTextChange: (text: string) => void
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
}

export function SearchBox({
  text,
  mode,
  size,
  onTextChange,
  onKeyDown,
}: SearchBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const large = size === SearchBoxSize.LARGE

  useSlashFocus(inputRef)

  useEffect(() => {
    if (window.matchMedia(FINE_POINTER).matches) inputRef.current?.focus()
  }, [])

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") onTextChange("")
    onKeyDown(event)
  }

  return (
    <div
      className={cn(
        "relative flex w-full items-center gap-3 rounded-full",
        large
          ? "h-15 bg-paper pr-3 pl-5.5 text-on-paper focus-within:outline-3 focus-within:outline-snake lg:h-16"
          : "h-13 bg-card pr-3 pl-5 focus-within:outline-2 focus-within:outline-ring"
      )}
    >
      <SearchIcon aria-hidden className="size-5 shrink-0" />
      <label htmlFor={SEARCH_INPUT_ID} className="sr-only">
        Search lemmas
      </label>
      <input
        id={SEARCH_INPUT_ID}
        ref={inputRef}
        data-testid={TEST_ID.SEARCH_INPUT}
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={MODE_COPY[mode].placeholder}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        enterKeyHint="search"
        className={cn(
          "h-full min-w-0 flex-1 bg-transparent text-[16px] text-ellipsis outline-none placeholder:font-sans placeholder:text-current/65 focus-visible:outline-none lg:text-[17px]",
          text && "font-mono"
        )}
      />
      {text ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onTextChange("")}
          className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-raised hover:text-foreground"
        >
          <XIcon aria-hidden className="size-4.5" />
        </button>
      ) : null}
    </div>
  )
}

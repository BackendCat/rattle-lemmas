import { TEST_ID } from "@site/shared/config"
import { useSlashFocus } from "@site/shared/react"
import type { QueryMode } from "@site/shared/search"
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

// On the home panel this is the bar of the turnstile; over results it is an
// ordinary field.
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
        "relative flex items-center",
        large
          ? "h-16 rounded-r-full bg-on-brand pr-6 text-[#f4f5f6] lg:h-20 lg:pr-10"
          : "h-14 rounded-full bg-raised px-5 focus-within:outline-1 focus-within:outline-muted-foreground/75 lg:-ml-5"
      )}
    >
      {large ? (
        <span
          aria-hidden
          className="absolute inset-y-0 right-full w-(--reach) bg-on-brand"
        />
      ) : null}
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
          "h-full min-w-0 flex-1 bg-transparent font-mono outline-none placeholder:text-current/70 focus-visible:outline-none",
          large
            ? "text-[16px] max-lg:placeholder:text-[14px] lg:text-[24px]"
            : "text-[16px] lg:text-[18px]"
        )}
      />
    </div>
  )
}

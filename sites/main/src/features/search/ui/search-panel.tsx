import { pageSlug } from "@site/shared/lemma"
import { IndexState, QueryMode, useLemmaSearch } from "@site/shared/search"
import type { SearchOutcome } from "@site/shared/search"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import type { KeyboardEvent, ReactNode } from "react"

import { SEARCH_INPUT_ID } from "../lib/focus-search"
import { IndexFailure } from "./index-failure"
import { Results } from "./results"
import { ModeTabs } from "./mode-tabs"
import { SearchBox, SearchBoxSize } from "./search-box"

export interface SearchParts {
  box: ReactNode
  modes: ReactNode
}

interface SearchPanelProps {
  text: string
  mode: QueryMode
  indexBytes: number
  emptyState: ReactNode
  // Lays the parts out. The box must stay at one place in the tree so it keeps
  // focus when the first keystroke turns the page into results.
  frame: (parts: SearchParts, searching: boolean) => ReactNode
  onChange: (text: string, mode: QueryMode) => void
}

export function SearchPanel({
  text,
  mode,
  indexBytes,
  emptyState,
  frame,
  onChange,
}: SearchPanelProps) {
  const navigate = useNavigate()
  const { status, outcome, current } = useLemmaSearch(text, mode)
  const [selected, setSelected] = useState(0)
  // Enter pressed before the answer for the current text arrived.
  const openWhenCurrent = useRef(false)
  const hasText = text.trim().length > 0
  const results = resultsOf(current)
  const shown = hasText ? (current ?? outcome) : undefined

  useEffect(() => {
    setSelected(0)
    if (!current || !openWhenCurrent.current) return
    openWhenCurrent.current = false
    const first = resultsOf(current).at(0)
    if (first)
      void navigate({
        to: "/lemma/$slug/",
        params: { slug: pageSlug(first) },
      })
  }, [current, navigate])

  useEffect(() => {
    document
      .getElementById(rowId(selected))
      ?.scrollIntoView({ block: "nearest" })
  }, [selected])

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault()
        setSelected((index) =>
          Math.min(index + 1, Math.max(results.length - 1, 0))
        )
        return
      case "ArrowUp":
        event.preventDefault()
        setSelected((index) => Math.max(index - 1, 0))
        return
      case "Enter": {
        if (!current) {
          openWhenCurrent.current = true
          return
        }
        const result = results.at(selected)
        if (result)
          void navigate({
            to: "/lemma/$slug/",
            params: { slug: pageSlug(result) },
          })
      }
    }
  }

  function handleTextChange(next: string) {
    openWhenCurrent.current = false
    onChange(next, mode)
  }

  function handleModeChange(next: QueryMode) {
    openWhenCurrent.current = false
    onChange(text, next)
    document.getElementById(SEARCH_INPUT_ID)?.focus()
  }

  const parts = {
    box: (
      <SearchBox
        text={text}
        mode={mode}
        size={hasText ? SearchBoxSize.COMPACT : SearchBoxSize.LARGE}
        onTextChange={handleTextChange}
        onKeyDown={handleKeyDown}
      />
    ),
    modes: (
      <ModeTabs inked={!hasText} mode={mode} onChange={handleModeChange} />
    ),
  }

  return (
    <div className="min-w-0">
      {frame(parts, hasText)}
      {status.state === IndexState.FAILED ? (
        <IndexFailure message={status.message} />
      ) : null}
      {hasText && status.state !== IndexState.FAILED ? (
        <Results
          status={status}
          indexBytes={indexBytes}
          outcome={shown}
          stale={!current}
          selected={selected}
          rowId={rowId}
          onSelect={setSelected}
          onTryUses={(names) => onChange(names, QueryMode.USES)}
        />
      ) : null}
      {hasText ? null : emptyState}
    </div>
  )
}

function resultsOf(outcome: SearchOutcome | undefined) {
  if (!outcome || "error" in outcome.reply) return []
  return outcome.reply.found.answer.results
}

function rowId(index: number) {
  return `search-result-${index}`
}

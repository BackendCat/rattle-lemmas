import { pageSlug } from "@site/shared/lemma"
import {
  IndexState,
  QueryMode,
  retryIndex,
  useLemmaSearch,
} from "@site/shared/search"
import type { SearchOutcome } from "@site/shared/search"
import { Link, useNavigate } from "@tanstack/react-router"
import { RotateCwIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { KeyboardEvent, ReactNode } from "react"

import { Button } from "@/shared/ui/shadcn/button"

import { Results } from "./results"
import { ModeTabs } from "./mode-tabs"
import { ResultsSummary } from "./results-summary"
import { SEARCH_INPUT_ID, SearchBox, SearchBoxSize } from "./search-box"

export type SearchParts = {
  box: ReactNode
  modes: ReactNode
  summary: ReactNode
}

type SearchPanelProps = {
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
        to: "/lemma/",
        search: { id: pageSlug(first) },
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
            to: "/lemma/",
            search: { id: pageSlug(result) },
          })
      }
    }
  }

  function handleTextChange(next: string) {
    openWhenCurrent.current = false
    onChange(next, mode)
  }

  function handleModeChange(next: QueryMode) {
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
    summary:
      shown && status.state !== IndexState.FAILED ? (
        <ResultsSummary outcome={shown} stale={!current} />
      ) : null,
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

function rowId(index: number) {
  return `search-result-${index}`
}

function resultsOf(outcome: SearchOutcome | undefined) {
  if (!outcome || "error" in outcome.reply) return []
  return outcome.reply.found.answer.results
}

function IndexFailure({ message }: { message: string | undefined }) {
  return (
    <div role="alert" className="axis-grid">
      <div className="axis-wanted flex flex-col gap-4 py-4">
        <p className="text-[22px] leading-tight font-title">
          The search index could not be loaded.
        </p>
        <p className="text-muted-foreground">{message}</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button
            variant="secondary"
            className="h-10 rounded-full px-5 font-medium"
            onClick={retryIndex}
          >
            <RotateCwIcon aria-hidden />
            Retry
          </Button>
          <Link to="/browse/" className="font-semibold prose-link">
            Browse instead
          </Link>
          <span className="text-muted-foreground">
            or in a terminal: <code>npx -y rattle-lemmas find</code>
          </span>
        </div>
      </div>
    </div>
  )
}

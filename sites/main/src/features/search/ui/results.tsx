import { TEST_ID } from "@site/shared/config"
import { lemmaTitle, normalizeQuery } from "@site/shared/lemma"
import {
  IndexState,
  QueryMode,
  findCommand,
  matchReason,
} from "@site/shared/search"
import type { IndexStatus, SearchOutcome } from "@site/shared/search"
import { CircleHelpIcon, TargetIcon } from "lucide-react"
import { Fragment } from "react"

import { MatchedWords, Statement } from "@/entities/lemma"
import { CodeLanguage } from "@/shared/lib/code-tokens"
import { BeadLoader } from "@/shared/ui/brand/bead-loader"
import { CopyLine } from "@/shared/ui/copy-field"
import { Panel } from "@/shared/ui/panel"
import { StickyColumn } from "@/shared/ui/sticky-column"

import { EqualMatches } from "./equal-matches"
import { IndexLoading } from "./index-loading"
import { MarksLegend } from "./marks-legend"
import { NoResult } from "./no-result"
import { ResultRow } from "./result-row"
import {
  RESULTS_HEADING_ID,
  ResultsSummary,
  resultsTitle,
} from "./results-summary"

// One or two letters are variables, not something to look for.
const DEFINITION_WORD = /^\p{L}.{2,}/u

interface ResultsProps {
  status: IndexStatus
  indexBytes: number
  outcome: SearchOutcome | undefined
  stale: boolean
  selected: number
  rowId: (index: number) => string
  onSelect: (index: number) => void
  onTryUses: (names: string) => void
}

export function Results({
  status,
  indexBytes,
  outcome,
  stale,
  selected,
  rowId,
  onSelect,
  onTryUses,
}: ResultsProps) {
  if (
    !outcome ||
    (stale &&
      ("error" in outcome.reply || !outcome.reply.found.answer.results.length))
  )
    return (
      <p
        data-testid={TEST_ID.SEARCH_STATE}
        role="status"
        className="flex items-center gap-4 px-1 py-6 text-[16.5px] text-soft-foreground"
      >
        <BeadLoader />
        {status.state === IndexState.READY ? (
          "Searching..."
        ) : (
          <IndexLoading bytes={indexBytes} />
        )}
      </p>
    )

  const { reply, text, mode } = outcome
  if ("error" in reply)
    return (
      <p
        role="alert"
        className="surface p-6 text-[18px] leading-snug font-medium"
      >
        {reply.error}
      </p>
    )

  const { answer, notes } = reply.found
  const { results, readAs, equalMatchesNotShown } = answer
  const count = results.length
  const selectedResult = results.at(selected)
  const firstWithParameters = results.findIndex(
    ({ moduleParameters }) => moduleParameters
  )
  const words = text
    .split(/[\s()[\]{},]+/u)
    .filter((word) => DEFINITION_WORD.test(word))
  const reasons = results.map((result) => matchReason(result, notes[result.id]))

  return (
    <section
      aria-labelledby={RESULTS_HEADING_ID}
      aria-busy={stale}
      className="min-w-0"
    >
      <ResultsSummary answer={answer} stale={stale} />
      <div
        inert={stale}
        className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]"
      >
        {count ? (
          <div className="min-w-0">
            <ol
              aria-label="Results"
              className={stale ? "opacity-50" : undefined}
            >
              <MatchedWords value={new Set(words)}>
                {results.map((result, index) => (
                  <Fragment key={result.id}>
                    {reasons[index] === reasons[index - 1] ? null : (
                      <GroupHeading text={reasons[index]} />
                    )}
                    <ResultRow
                      id={rowId(index)}
                      result={result}
                      note={notes[result.id]}
                      selected={index === selected}
                      explainParameters={index === firstWithParameters}
                      onSelect={() => onSelect(index)}
                    />
                  </Fragment>
                ))}
              </MatchedWords>
            </ol>
            {equalMatchesNotShown ? (
              <EqualMatches count={equalMatchesNotShown} readAs={readAs} />
            ) : null}
          </div>
        ) : (
          <NoResult key={text} text={text} onTryUses={onTryUses} />
        )}
        <aside className="h-full min-w-0">
          <StickyColumn className="flex flex-col gap-4">
            {readAs === QueryMode.GOAL ? (
              <Panel title="Your goal" icon={TargetIcon}>
                <Statement statement={normalizeQuery(text)} />
              </Panel>
            ) : null}
            <Panel>
              <CopyLine
                title="Same search in a terminal"
                language={CodeLanguage.SHELL}
                text={findCommand(text, mode)}
              />
            </Panel>
            {count ? (
              <Panel title="What the marks mean" icon={CircleHelpIcon}>
                <MarksLegend />
              </Panel>
            ) : null}
          </StickyColumn>
        </aside>
      </div>
      <p aria-live="polite" className="sr-only">
        {stale || !selectedResult
          ? ""
          : `${resultsTitle(count)}. Selected ${selected + 1} of ${count}: ${lemmaTitle(selectedResult)}.`}
      </p>
    </section>
  )
}

// Said once above the rows it is true of.
function GroupHeading({ text }: { text: string }) {
  return (
    <li className="px-1 pt-5 pb-2 first:pt-0">
      <h3 className="text-[14.5px] text-muted-foreground">{text}</h3>
    </li>
  )
}

import { TEST_ID } from "@site/shared/config"
import { lemmaTitle, normalizeQuery } from "@site/shared/lemma"
import {
  IndexState,
  QueryMode,
  findCommand,
  matchReason,
} from "@site/shared/search"
import type { IndexStatus, SearchOutcome } from "@site/shared/search"
import { Fragment } from "react"

import { Statement } from "@/entities/lemma"
import { CopyLine } from "@/shared/ui/copy-field"
import { Disclosure } from "@/shared/ui/disclosure"
import { Panel } from "@/shared/ui/panel"

import { IndexLoading } from "./index-loading"
import { MarksLegend } from "./marks-legend"
import { NoResult } from "./no-result"
import { ResultRow } from "./result-row"
import {
  RESULTS_HEADING_ID,
  ResultsSummary,
  resultsTitle,
} from "./results-summary"

type ResultsProps = {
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
  if (!outcome)
    return (
      <p
        data-testid={TEST_ID.SEARCH_STATE}
        role="status"
        className="px-1 py-6 text-[16.5px] text-soft-foreground"
      >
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
  const { results, readAs } = answer
  const count = results.length
  const selectedResult = results.at(selected)
  const firstWithParameters = results.findIndex(
    ({ moduleParameters }) => moduleParameters
  )
  const reasons = results.map((result) => matchReason(result, notes[result.id]))

  return (
    <section
      aria-labelledby={RESULTS_HEADING_ID}
      aria-busy={stale}
      className="min-w-0"
    >
      <ResultsSummary answer={answer} stale={stale} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {count ? (
          <ol
            aria-label="Results"
            inert={stale}
            className={stale ? "min-w-0 opacity-50" : "min-w-0"}
          >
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
          </ol>
        ) : (
          <NoResult key={text} text={text} onTryUses={onTryUses} />
        )}
        <aside className="flex min-w-0 flex-col gap-4">
          {readAs === QueryMode.GOAL ? (
            <Panel title="Your goal">
              <Statement statement={normalizeQuery(text)} />
            </Panel>
          ) : null}
          <Panel>
            <CopyLine
              title="Same search in a terminal"
              text={findCommand(text, mode)}
            />
          </Panel>
          {count ? (
            <Panel className="py-2.5! sm:py-3.5!">
              <Disclosure summary="What the marks mean">
                <MarksLegend />
              </Disclosure>
            </Panel>
          ) : null}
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

import { TEST_ID } from "@site/shared/config"
import { KIND_ORDER, lemmaTitle, normalizeQuery } from "@site/shared/lemma"
import {
  IndexState,
  QueryMode,
  findCommand,
  matchReason,
} from "@site/shared/search"
import type { IndexStatus, SearchOutcome } from "@site/shared/search"
import { Fragment } from "react"

import {
  CHECK_MEANING,
  CheckPill,
  CheckState,
  KIND_COPY,
  KindTag,
  Sequent,
} from "@/entities/lemma"
import { CopyField } from "@/shared/ui/copy-field"
import { Disclosure } from "@/shared/ui/disclosure"

import { IndexLoading } from "./index-loading"
import { NoResult } from "./no-result"
import { ResultRow } from "./result-row"
import { RESULTS_HEADING_ID, resultsTitle } from "./results-summary"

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
      <div className="axis-grid">
        <p
          data-testid={TEST_ID.SEARCH_STATE}
          role="status"
          className="axis-wanted text-muted-foreground"
        >
          {status.state === IndexState.READY ? (
            "Searching..."
          ) : (
            <IndexLoading bytes={indexBytes} />
          )}
        </p>
      </div>
    )

  const { reply, text, mode } = outcome
  if ("error" in reply)
    return (
      <div className="axis-grid">
        <p
          role="alert"
          className="axis-wanted py-4 text-[22px] leading-snug font-title"
        >
          {reply.error}
        </p>
      </div>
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
      <div className="panel-rows">
        {readAs === QueryMode.GOAL ? (
          <div className="panel-row">
            <Sequent statement={normalizeQuery(text)} line="bg-brand">
              <p className="text-[14px] text-muted-foreground">
                Your goal, as searched
              </p>
            </Sequent>
          </div>
        ) : null}
        {count ? (
          <ol
            aria-label="Results"
            inert={stale}
            className={stale ? "opacity-50" : undefined}
          >
            {results.map((result, index) => (
              <Fragment key={result.id}>
                {reasons[index] === reasons[index - 1] ? null : (
                  <GroupHeading text={reasons[index]} />
                )}
                <ResultRow
                  id={rowId(index)}
                  result={result}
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
      </div>
      <div className="axis-grid pt-8">
        <div className="axis-wanted">
          {count ? (
            <Disclosure summary="What the marks mean">
              <Legend />
            </Disclosure>
          ) : null}
          <Disclosure summary="Run this search in a terminal">
            <CopyField
              label="terminal command"
              prompt="$"
              text={findCommand(text, mode)}
            />
            <p>Needs Node 22 or later.</p>
          </Disclosure>
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {stale || !selectedResult
          ? ""
          : `${resultsTitle(count)}. Selected ${selected + 1} of ${count}: ${lemmaTitle(selectedResult)}.`}
      </p>
    </section>
  )
}

function Legend() {
  return (
    <>
      <ul className="flex flex-col gap-2">
        {KIND_ORDER.map((kind) => (
          <li
            key={kind}
            className="flex flex-wrap items-center gap-x-3 gap-y-1"
          >
            <KindTag kind={kind} />
            <span>{KIND_COPY[kind].next}</span>
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-2">
        {Object.values(CheckState).map((state) => (
          <li
            key={state}
            className="flex flex-wrap items-center gap-x-3 gap-y-1"
          >
            <CheckPill state={state} />
            <span>{CHECK_MEANING[state]}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

// Said once above the rows it is true of.
function GroupHeading({ text }: { text: string }) {
  return (
    <li className="axis-grid px-2.5 pt-4 pb-2 lg:px-5">
      <h3 className="axis-wanted text-muted-foreground">{text}</h3>
    </li>
  )
}

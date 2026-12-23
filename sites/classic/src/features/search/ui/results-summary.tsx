import { TEST_ID } from "@site/shared/config"
import { QueryMode } from "@site/shared/search"
import type { SearchOutcome } from "@site/shared/search"

import { MODE_COPY } from "../config/mode-copy"

export const RESULTS_HEADING_ID = "results-heading"

type ResultsSummaryProps = {
  outcome: SearchOutcome
  stale: boolean
}

export function ResultsSummary({ outcome, stale }: ResultsSummaryProps) {
  const { reply } = outcome
  if ("error" in reply) return null
  const { results, readAs, message } = reply.found.answer
  const count = results.length

  return (
    <div className="flex flex-col gap-1">
      <h2
        id={RESULTS_HEADING_ID}
        className="text-[22px] leading-tight font-title"
      >
        {stale ? "Searching..." : resultsTitle(count)}
      </h2>
      <p
        data-testid={TEST_ID.SEARCH_STATE}
        className="text-[14px] text-muted-foreground"
      >
        Read as: {MODE_COPY[readAs].label}.{" "}
        {count ? (
          <span className="lg:block">Search ranks, the checker decides.</span>
        ) : null}{" "}
        {/* The advice for a goal without results is on the page already, with
            its actions. */}
        {count || readAs !== QueryMode.GOAL ? message : null}
      </p>
    </div>
  )
}

export function resultsTitle(count: number) {
  if (count === 1) return "1 candidate"
  return count ? `Top ${count} candidates` : "No confident match"
}

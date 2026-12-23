import { TEST_ID } from "@site/shared/config"
import { QueryMode } from "@site/shared/search"
import type { QueryAnswer, ReadAs } from "@site/shared/search"

export const RESULTS_HEADING_ID = "results-heading"

const READ_AS: Record<ReadAs, string> = {
  [QueryMode.GOAL]: "a goal",
  [QueryMode.USES]: "definitions",
  [QueryMode.NAME]: "a lemma name",
}

interface ResultsSummaryProps {
  answer: QueryAnswer["answer"]
  stale: boolean
}

export function ResultsSummary({ answer, stale }: ResultsSummaryProps) {
  const { results, readAs, message } = answer
  const count = results.length

  return (
    <div className="flex flex-col gap-0.5 px-1 pt-2 pb-4">
      <h2
        id={RESULTS_HEADING_ID}
        className="text-[24px] leading-tight font-title"
      >
        {stale ? "Searching..." : resultsTitle(count)}
      </h2>
      <p
        data-testid={TEST_ID.SEARCH_STATE}
        className="text-[14.5px] text-muted-foreground"
      >
        Read as {READ_AS[readAs]}.{" "}
        {count && readAs !== QueryMode.NAME
          ? "These are the closest, so check that the premises fit your goal."
          : null}{" "}
        {/* The advice for a goal without results is on the page already, with
            its actions. */}
        {count || readAs !== QueryMode.GOAL ? message : null}
      </p>
    </div>
  )
}

export function resultsTitle(count: number) {
  if (count === 1) return "1 result"
  return count ? `Top ${count} results` : "No match in the index"
}

import { TEST_ID } from "@site/shared/config"
import { QueryMode } from "@site/shared/search"
import type { ReadAs } from "@site/shared/search"

interface EqualMatchesProps {
  count: number
  readAs: ReadAs
}

// The list ends at a tie: these fit the query as well as its last row.
export function EqualMatches({ count, readAs }: EqualMatchesProps) {
  const isName = readAs === QueryMode.NAME
  return (
    <p
      data-testid={TEST_ID.EQUAL_MATCHES}
      className="px-1 pt-5 text-[14.5px] text-muted-foreground"
    >
      {count.toLocaleString("en")} more{" "}
      {count === 1 ? "lemma has" : "lemmas have"}{" "}
      {isName
        ? "this name. Paste your goal to bring the right one up."
        : "as good a match as the last one here. Add types and premises to your goal to bring the right one up."}
    </p>
  )
}

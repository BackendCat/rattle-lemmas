import type { LemmaKind } from "@site/shared/lemma"

import { cn } from "@/shared/lib/utils"
import { PILL } from "@/shared/ui/pill"

import {
  CHECK_MEANING,
  CheckState,
  checkShort,
  checkState,
} from "../config/check-copy"
import { CHECK_VISUAL } from "../config/visuals"

// Filled as far as something was checked. Kinds are made of bars, checks of
// discs, so the two never read as one list.
const DISC_PATH: Record<CheckState, string> = {
  [CheckState.CHECKED]: "M6 0a6 6 0 1 1 0 12A6 6 0 0 1 6 0z",
  [CheckState.PROVED_IN_RATTLE]:
    "M6 0a6 6 0 1 1 0 12A6 6 0 0 1 6 0zm0 2v8a4 4 0 0 0 0-8z",
  [CheckState.NOT_CHECKED]:
    "M6 0a6 6 0 1 1 0 12A6 6 0 0 1 6 0zm0 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
}

type CheckMarkProps = {
  kind: LemmaKind
  checked: boolean
  // In a table the pills form a column of their own, to the right of the text.
  tabular?: boolean
}

export function CheckMark({ kind, checked, tabular = false }: CheckMarkProps) {
  const state = checkState(kind, checked)
  const short = checkShort(kind, checked)
  return (
    <span
      className={cn(
        "inline-flex flex-wrap items-center gap-x-2.5 gap-y-1",
        tabular && "contents"
      )}
    >
      <CheckPill
        state={state}
        className={tabular ? "lg:order-3 lg:min-w-38" : undefined}
      />
      {short ? (
        <span className={cn("text-muted-foreground", tabular && "lg:order-1")}>
          {short}
        </span>
      ) : null}
    </span>
  )
}

type CheckPillProps = {
  state: CheckState
  className?: string | undefined
}

export function CheckPill({ state, className }: CheckPillProps) {
  const { text, tint } = CHECK_VISUAL[state]
  return (
    <span
      title={CHECK_MEANING[state]}
      className={cn(PILL, text, tint, className)}
    >
      <svg viewBox="0 0 12 12" aria-hidden className="size-3 fill-current">
        <path fillRule="evenodd" d={DISC_PATH[state]} />
      </svg>
      {state}
    </span>
  )
}

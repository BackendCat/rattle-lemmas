import { LemmaKind } from "@site/shared/lemma"

import { cn } from "@/shared/lib/utils"
import { PILL } from "@/shared/ui/pill"

import { KIND_COPY } from "../config/kind-copy"
import { KIND_VISUAL } from "../config/visuals"

// One turnstile, five bars. A whole bar carries you to the conclusion: it ends
// in the proof itself (tactic), comes off Rattle's own second stem (rattle) or
// is ours (rattle-lemmas). A broken bar has no import: cut (rattle-private) or
// only dotted towards somewhere else (link-only).
const MARK_PATH: Record<LemmaKind, string> = {
  [LemmaKind.TACTIC]: "M3 3v18M3 12h10M16 10h3v4h-3z",
  [LemmaKind.RATTLE]: "M3 3v18M9 3v18M9 12h12",
  [LemmaKind.LIBRARY]: "M3 3v18M3 12h17",
  [LemmaKind.PRIVATE]: "M3 3v18M3 12h5M15 12h5",
  [LemmaKind.LINK_ONLY]: "M3 3v18M10 12h.01M15.500 12h.01M21 12h.01",
}

type KindMarkProps = {
  kind: LemmaKind
  className?: string
}

export function KindMark({ kind, className }: KindMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn(
        "size-4 shrink-0 fill-none stroke-current stroke-[3.4]",
        className
      )}
    >
      <path d={MARK_PATH[kind]} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function KindTag({ kind, className }: KindMarkProps) {
  const { text, tint } = KIND_VISUAL[kind]
  return (
    <span
      title={KIND_COPY[kind].meaning}
      className={cn(PILL, text, tint, className)}
    >
      <KindMark kind={kind} />
      {kind}
    </span>
  )
}

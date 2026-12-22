import { LemmaKind } from "@site/shared/lemma"

export const CheckState = {
  CHECKED: "checked",
  PROVED_IN_RATTLE: "proved in Rattle",
  NOT_CHECKED: "not checked",
} as const
export type CheckState = (typeof CheckState)[keyof typeof CheckState]

export const CHECK_MEANING: Record<CheckState, string> = {
  [CheckState.CHECKED]:
    "AnTT accepted a proof here that states or uses this lemma.",
  [CheckState.PROVED_IN_RATTLE]:
    "The proof is in Rattle and the import works. No example here uses it.",
  [CheckState.NOT_CHECKED]:
    "Nothing was checked here: a private declaration or a link.",
}

export function checkState(kind: LemmaKind, checked: boolean): CheckState {
  if (checked) return CheckState.CHECKED
  if (kind === LemmaKind.RATTLE) return CheckState.PROVED_IN_RATTLE
  return CheckState.NOT_CHECKED
}

const CHECKED_SHORT: Partial<Record<LemmaKind, string>> = {
  [LemmaKind.TACTIC]: "example proof",
  [LemmaKind.RATTLE]: "used in a proof here",
  [LemmaKind.LIBRARY]: "proof in this library",
}

// What was checked depends on the kind of lemma.
export function checkShort(kind: LemmaKind, checked: boolean) {
  return checked ? CHECKED_SHORT[kind] : undefined
}

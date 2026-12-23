import { LemmaKind } from "@site/shared/lemma"

export interface CheckCopy {
  checked: boolean
  label: string
  meaning: string
}

// `checked` in the package means more than a working import: AnTT accepted a
// proof of ours that is this lemma or uses it.
const CHECKED: CheckCopy = {
  checked: true,
  label: "checked",
  meaning: "AnTT accepted a proof here that states or uses this lemma.",
}
const PROVED_IN_RATTLE: CheckCopy = {
  checked: false,
  label: "proved in Rattle",
  meaning:
    "The proof is in Rattle and the import works. We have no example that uses it.",
}

const CHECKED_MEANING: Partial<Record<LemmaKind, string>> = {
  [LemmaKind.TACTIC]: "AnTT accepted this example proof here.",
  [LemmaKind.RATTLE]: "AnTT accepted an example here that uses this lemma.",
  [LemmaKind.LIBRARY]: "AnTT accepted the proof in this library.",
}

export const NOT_CHECKED = "We have not checked a proof of this one."

export const CHECK_LEGEND = [CHECKED, PROVED_IN_RATTLE]

// Undefined for a lemma nobody checked here: its kind already says why.
export function checkCopy(kind: LemmaKind, checked: boolean) {
  if (checked)
    return { ...CHECKED, meaning: CHECKED_MEANING[kind] ?? CHECKED.meaning }
  return kind === LemmaKind.RATTLE ? PROVED_IN_RATTLE : undefined
}

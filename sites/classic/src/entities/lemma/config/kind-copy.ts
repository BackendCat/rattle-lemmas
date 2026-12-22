import { LemmaKind } from "@site/shared/lemma"

// "meaning" says what a reader gets, "next" what to do with it.
export const KIND_COPY: Record<LemmaKind, { meaning: string; next: string }> = {
  [LemmaKind.TACTIC]: {
    meaning: "Proofs to paste",
    next: "Paste the complete example, imports included.",
  },
  [LemmaKind.RATTLE]: {
    meaning: "Lemmas to import from Rattle",
    next: "Import it from Rattle.",
  },
  [LemmaKind.LIBRARY]: {
    meaning: "Lemmas to install from here",
    next: "Install rattle-lemmas, then import it.",
  },
  [LemmaKind.PRIVATE]: {
    meaning: "Private in Rattle, to read only",
    next: "Rattle does not export it, so it cannot be imported.",
  },
  [LemmaKind.LINK_ONLY]: {
    meaning: "Proved elsewhere, links only",
    next: "Read the proofs at their sources.",
  },
}

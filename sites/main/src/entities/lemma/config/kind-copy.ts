import { LemmaKind } from "@site/shared/lemma"

export const KIND_COPY: Record<LemmaKind, { meaning: string; next: string }> = {
  [LemmaKind.TACTIC]: {
    meaning: "Proofs to paste",
    next: "A short proof. Paste it with its imports.",
  },
  [LemmaKind.RATTLE]: {
    meaning: "Import from Rattle",
    next: "A public lemma of Rattle itself. Import it.",
  },
  [LemmaKind.LIBRARY]: {
    meaning: "Import from this library",
    next: "A lemma of this library. Install the package, then import it.",
  },
  [LemmaKind.PRIVATE]: {
    meaning: "Private in Rattle",
    next: "Rattle has it but does not export it. You can read the proof, not import it.",
  },
  [LemmaKind.LINK_ONLY]: {
    meaning: "Links to projects",
    next: "Proved in somebody's project. Follow the link to read it.",
  },
}

import { LemmaKind } from "@site/shared/lemma"

import { CheckState } from "./check-copy"

type Visual = { text: string; tint: string }

// Literal class names so Tailwind can see them.
export const KIND_VISUAL: Record<LemmaKind, Visual & { fill: string }> = {
  [LemmaKind.TACTIC]: {
    text: "text-kind-tactic",
    tint: "bg-kind-tactic/12",
    fill: "bg-kind-tactic",
  },
  [LemmaKind.RATTLE]: {
    text: "text-kind-upstream",
    tint: "bg-kind-upstream/12",
    fill: "bg-kind-upstream",
  },
  [LemmaKind.LIBRARY]: {
    text: "text-kind-registry",
    tint: "bg-kind-registry/12",
    fill: "bg-kind-registry",
  },
  [LemmaKind.PRIVATE]: {
    text: "text-kind-hidden",
    tint: "bg-kind-hidden/12",
    fill: "bg-kind-hidden",
  },
  [LemmaKind.LINK_ONLY]: {
    text: "text-kind-link",
    tint: "bg-kind-link/12",
    fill: "bg-kind-link",
  },
}

export const CHECK_VISUAL: Record<CheckState, Visual> = {
  [CheckState.CHECKED]: {
    text: "text-status-accepted",
    tint: "bg-status-accepted/12",
  },
  [CheckState.PROVED_IN_RATTLE]: {
    text: "text-status-inferred",
    tint: "bg-status-inferred/12",
  },
  [CheckState.NOT_CHECKED]: {
    text: "text-status-unchecked",
    tint: "bg-status-unchecked/12",
  },
}

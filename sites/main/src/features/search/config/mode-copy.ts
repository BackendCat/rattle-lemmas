import { QueryMode } from "@site/shared/search"

export const MODE_COPY: Record<
  QueryMode,
  { label: string; placeholder: string }
> = {
  [QueryMode.AUTO]: {
    label: "Auto",
    placeholder: "Goal, definitions or lemma name",
  },
  [QueryMode.GOAL]: {
    label: "Goal",
    placeholder: "length (reverse xs) = length xs",
  },
  [QueryMode.USES]: { label: "Definitions", placeholder: "length take" },
  [QueryMode.NAME]: { label: "Lemma or ID", placeholder: "drop_take_swap" },
}

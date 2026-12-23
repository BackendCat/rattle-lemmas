import { QueryMode } from "@site/shared/search"
import { BracesIcon, TagIcon, TargetIcon } from "lucide-react"
import type { LucideIcon } from "lucide-react"

export interface SearchWay {
  mode: QueryMode
  icon: LucideIcon
  title: string
  example: string
  gives: string
}

// What the one search box understands, each with a query to try.
export const WAYS: SearchWay[] = [
  {
    mode: QueryMode.GOAL,
    icon: TargetIcon,
    title: "Paste a goal",
    example: "length (reverse xs) = length xs",
    gives: "Lemmas that prove it, closest first.",
  },
  {
    mode: QueryMode.USES,
    icon: BracesIcon,
    title: "Name the definitions",
    example: "length take",
    gives: "Lemmas that use all of them.",
  },
  {
    mode: QueryMode.NAME,
    icon: TagIcon,
    title: "Know the name",
    example: "drop_take_swap",
    gives: "The lemma itself, by name or ID.",
  },
]

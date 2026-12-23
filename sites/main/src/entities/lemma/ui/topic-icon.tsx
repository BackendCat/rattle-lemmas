import {
  ArrowUpNarrowWideIcon,
  BinaryIcon,
  BracketsIcon,
  CaseSensitiveIcon,
  EllipsisIcon,
  HashIcon,
  InfinityIcon,
  ShapesIcon,
  ToggleLeftIcon,
  WormIcon,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { Topic } from "@site/shared/lemma"

// Outline icons from the set the marks use, so the page has one icon family.
export const TOPIC_ICON: Record<Topic, LucideIcon> = {
  [Topic.LISTS]: BracketsIcon,
  [Topic.NUMBERS]: HashIcon,
  [Topic.LOGIC]: ToggleLeftIcon,
  [Topic.BITS]: BinaryIcon,
  [Topic.ALGEBRA]: ArrowUpNarrowWideIcon,
  [Topic.REALS]: InfinityIcon,
  [Topic.TEXT]: CaseSensitiveIcon,
  [Topic.TYPES]: ShapesIcon,
  [Topic.RATTLE]: WormIcon,
  [Topic.OTHER]: EllipsisIcon,
}

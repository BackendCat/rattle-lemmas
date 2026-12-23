import type { Topic } from "@site/shared/lemma"

import { cn } from "@/shared/lib/utils"

import { TOPIC_COPY } from "../config/topics"
import { TOPIC_ICON } from "./topic-icon"

export const TileSize = {
  SMALL: "SMALL",
  ROW: "ROW",
  LARGE: "LARGE",
} as const
export type TileSize = (typeof TileSize)[keyof typeof TileSize]

// In a list of filters the icon stands bare, like the marks beside it.
const TILE_CLASS: Record<TileSize, string> = {
  [TileSize.SMALL]: "size-7 text-soft-foreground",
  [TileSize.ROW]:
    "size-11 rounded-[14px] bg-raised text-soft-foreground sm:size-12",
  // Beside a page title the tile carries the brand colour.
  [TileSize.LARGE]: "size-16 rounded-[20px] bg-field text-on-field lg:size-19",
}
const ICON_CLASS: Record<TileSize, string> = {
  [TileSize.SMALL]: "size-4",
  [TileSize.ROW]: "size-5.5",
  [TileSize.LARGE]: "size-8 lg:size-9",
}

interface TopicTileProps {
  topic: Topic
  size?: TileSize
}

export function TopicTile({ topic, size = TileSize.ROW }: TopicTileProps) {
  const { label } = TOPIC_COPY[topic]
  const Icon = TOPIC_ICON[topic]
  return (
    <span
      title={label}
      className={cn("grid shrink-0 place-items-center", TILE_CLASS[size])}
    >
      <Icon
        aria-hidden
        className={cn(
          "transition-colors lit:text-brand-text",
          ICON_CLASS[size]
        )}
      />
      <span className="sr-only">{label}</span>
    </span>
  )
}

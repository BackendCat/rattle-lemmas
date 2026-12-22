import type { Topic } from "@site/shared/lemma"

import { cn } from "@/shared/lib/utils"

import { TOPIC_COPY } from "../config/topics"

export const TileSize = {
  SMALL: "small",
  ROW: "row",
  LARGE: "large",
} as const
export type TileSize = (typeof TileSize)[keyof typeof TileSize]

const SIZE_CLASS: Record<TileSize, string> = {
  [TileSize.SMALL]: "size-7 rounded-[9px] text-[12px]",
  [TileSize.ROW]:
    "size-11 rounded-[14px] text-[17px] sm:size-12 sm:text-[19px]",
  [TileSize.LARGE]:
    "size-16 rounded-[20px] text-[27px] lg:size-19 lg:text-[31px]",
}

type TopicTileProps = {
  topic: Topic
  size?: TileSize
}

export function TopicTile({ topic, size = TileSize.ROW }: TopicTileProps) {
  const { glyph, label, tile } = TOPIC_COPY[topic]
  return (
    <span
      title={label}
      className={cn(
        "grid shrink-0 place-items-center font-mono leading-none font-semibold tracking-[-0.12em] whitespace-nowrap",
        SIZE_CLASS[size],
        tile
      )}
    >
      <span aria-hidden>{glyph}</span>
      <span className="sr-only">{label}</span>
    </span>
  )
}

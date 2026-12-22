import type { LucideIcon } from "lucide-react"

import { cn } from "@/shared/lib/utils"

type SectionTileProps = {
  icon: LucideIcon
  className?: string
}

// The size of a large topic tile, in the colours of the field and the snake.
export function SectionTile({ icon: Icon, className }: SectionTileProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-16 shrink-0 place-items-center rounded-[20px] bg-field text-snake lg:size-19",
        className
      )}
    >
      <Icon className="size-7.5 lg:size-9" strokeWidth={1.9} />
    </span>
  )
}

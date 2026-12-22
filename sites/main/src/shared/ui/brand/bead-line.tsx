import { cn } from "@/shared/lib/utils"

export const Bead = {
  AMBER: "amber",
  CREAM: "cream",
  INK: "ink",
  GONE: "gone",
  // Keeps the place of an element that is not there.
  NONE: "none",
} as const
export type Bead = (typeof Bead)[keyof typeof Bead]

const BEAD_CLASS: Record<Bead, string> = {
  [Bead.AMBER]: "bg-snake text-snake-ink",
  [Bead.CREAM]: "bg-snake-belly text-snake-ink",
  [Bead.INK]: "bg-snake-ink text-snake-belly",
  [Bead.NONE]: "invisible",
  [Bead.GONE]: "border-2 border-dashed border-on-field/45 text-on-field/80",
}

export type BeadItem = { tone: Bead; label?: string }

type BeadLineProps = {
  items: BeadItem[]
}

// A list drawn as a piece of the snake: one band per element.
export function BeadLine({ items }: BeadLineProps) {
  return (
    <div className="flex gap-1">
      {items.map(({ tone, label }, index) => (
        <span
          key={index}
          className={cn(
            "grid h-8.5 min-w-0 flex-1 place-items-center rounded-[6px] font-mono text-[14px] font-semibold first:rounded-l-full last:rounded-r-full",
            BEAD_CLASS[tone]
          )}
        >
          {label}
        </span>
      ))}
    </div>
  )
}

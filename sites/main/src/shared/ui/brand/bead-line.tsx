import { cn } from "@/shared/lib/utils"

export const Bead = {
  // The elements the lemma is about.
  PICKED: "picked",
  PLAIN: "plain",
  // One element to follow with the eye.
  MARKED: "marked",
  // Dropped by the operation.
  GONE: "gone",
  // Came in from outside the list.
  NEW: "new",
  // Keeps the place of an element that is not there.
  NONE: "none",
} as const
export type Bead = (typeof Bead)[keyof typeof Bead]

const BEAD_CLASS: Record<Bead, string> = {
  [Bead.PICKED]: "bg-field text-on-field",
  [Bead.PLAIN]: "bg-raised-2 text-foreground",
  [Bead.MARKED]: "bg-snake-belly text-snake-ink",
  [Bead.NEW]: "border-2 border-field text-brand-text",
  [Bead.NONE]: "invisible",
  [Bead.GONE]: "border-2 border-dashed border-input text-muted-foreground",
}

// The same bands in the snake's own colours, for the blue field.
const ON_FIELD_CLASS: Record<Bead, string> = {
  [Bead.PICKED]: "bg-snake-belly text-snake-ink",
  [Bead.PLAIN]: "bg-snake-ink text-snake-belly",
  [Bead.MARKED]: "bg-snake-belly text-snake-ink",
  [Bead.NEW]: "border-2 border-snake-belly text-snake-belly",
  [Bead.NONE]: "invisible",
  [Bead.GONE]: "border-2 border-dashed border-snake-belly/70 text-snake-belly",
}

export type BeadItem = { tone: Bead; label?: string }

type BeadLineProps = {
  items: BeadItem[]
  onField?: boolean
}

// A list drawn as a piece of the snake: one band per element.
export function BeadLine({ items, onField = false }: BeadLineProps) {
  return (
    <div className="flex gap-1">
      {items.map(({ tone, label }, index) => (
        <span
          key={index}
          className={cn(
            "grid place-items-center rounded-[6px] font-mono font-semibold whitespace-nowrap first:rounded-l-full last:rounded-r-full",
            onField
              ? "h-9.5 min-w-10.5 px-2 text-[15px] max-sm:min-w-8 max-sm:px-1.5"
              : "h-8.5 min-w-0 flex-1 text-[14px]",
            (onField ? ON_FIELD_CLASS : BEAD_CLASS)[tone]
          )}
        >
          {label}
        </span>
      ))}
    </div>
  )
}

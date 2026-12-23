import { cn } from "@/shared/lib/utils"

const BEADS = [0, 1, 2, 3, 4]
const STEP_MS = 130

// A piece of the snake on its way, beside words that say what is loading.
export function BeadLoader() {
  return (
    <span aria-hidden className="inline-flex gap-1 align-[-0.2em]">
      {BEADS.map((bead) => (
        <span
          key={bead}
          className={cn(
            "bead-loading h-4.5 w-2.5 rounded-[4px]",
            bead % 2 ? "bg-raised-2" : "bg-field"
          )}
          style={{ animationDelay: `${bead * STEP_MS}ms` }}
        />
      ))}
    </span>
  )
}

import type { LemmaDrawing } from "@/entities/lemma"
import { BeadLine } from "@/shared/ui/brand/bead-line"

const ENTAILS = "\u22a2"

// One example of the lemma as a piece of the snake, in a low line: what goes
// in, what comes out.
export function Drawing({ drawing }: { drawing: LemmaDrawing }) {
  const { before, relation, after, example } = drawing
  return (
    <section
      aria-label="Example"
      className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-[24px] bg-field px-5 py-4 text-on-field sm:px-6"
    >
      {example ? (
        <p className="min-w-0 [overflow-wrap:anywhere]">
          <span className="pr-3 text-[14.5px]">For example</span>
          <code className="text-[15.5px] font-semibold">{example}</code>
        </p>
      ) : (
        <p className="text-[14.5px]">
          {relation === ENTAILS ? "What you have, what you get" : "For example"}
        </p>
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-2">
        <BeadLine items={before} onField />
        <span className="font-mono text-[18px] font-semibold">{relation}</span>
        <BeadLine items={after} onField />
      </div>
    </section>
  )
}

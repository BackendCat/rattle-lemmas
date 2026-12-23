import { KIND_ORDER } from "@site/shared/lemma"

import { CHECK_LEGEND, CheckLabel, KIND_COPY, KindTag } from "@/entities/lemma"
import { cn } from "@/shared/lib/utils"

interface MarksLegendProps {
  // Two columns where the page has the width for them.
  wide?: boolean
}

export function MarksLegend({ wide = false }: MarksLegendProps) {
  return (
    <dl
      className={cn(
        "grid gap-4 text-[14.5px] text-soft-foreground",
        wide && "gap-x-10 gap-y-5 sm:grid-cols-2"
      )}
    >
      {KIND_ORDER.map((kind) => (
        <div key={kind}>
          <dt>
            <KindTag kind={kind} />
          </dt>
          <dd className="pt-1.5">{KIND_COPY[kind].next}</dd>
        </div>
      ))}
      {CHECK_LEGEND.map((copy) => (
        <div key={copy.label}>
          <dt>
            <CheckLabel copy={copy} />
          </dt>
          <dd className="pt-1.5">{copy.meaning}</dd>
        </div>
      ))}
    </dl>
  )
}

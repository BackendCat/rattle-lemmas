import { KIND_ORDER } from "@site/shared/lemma"

import { CHECK_LEGEND, KIND_COPY, KindTag } from "@/entities/lemma"

export function MarksLegend() {
  return (
    <dl className="flex flex-col gap-4 text-[14.5px] text-soft-foreground">
      {KIND_ORDER.map((kind) => (
        <div key={kind}>
          <dt>
            <KindTag kind={kind} />
          </dt>
          <dd className="pt-1.5">{KIND_COPY[kind].next}</dd>
        </div>
      ))}
      {CHECK_LEGEND.map(({ label, meaning }) => (
        <div key={label}>
          <dt className="font-semibold">{label}</dt>
          <dd className="pt-0.5">{meaning}</dd>
        </div>
      ))}
    </dl>
  )
}

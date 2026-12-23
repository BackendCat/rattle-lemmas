import type { RepeatedFacts } from "@site/shared/lemma"
import type { ReactNode } from "react"

interface RepeatedStripProps {
  repeated: RepeatedFacts
}

// Why a registry of lemmas is worth having, in three numbers.
export function RepeatedStrip({ repeated }: RepeatedStripProps) {
  const { proofs, facts, answered, authors } = repeated
  return (
    <ul aria-label="Repeated work" className="grid gap-2.5 pb-8 sm:grid-cols-3">
      <Figure
        value={proofs.toLocaleString("en")}
        label="repeated proofs"
        meaning="Proofs of a fact that Rattle or another author has proved too. An author counts once for a fact, and the first author of a fact that Rattle lacks is not counted."
      />
      <Figure
        value={
          <>
            {answered.toLocaleString("en")}{" "}
            <span className="text-[20px] text-muted-foreground">
              of {facts.toLocaleString("en")}
            </span>
          </>
        }
        label="shared facts are ready to use"
        meaning="Of the facts that two or more authors proved, those you can now import from Rattle or this library, or paste as a tactic."
      />
      <Figure
        value={authors.toLocaleString("en")}
        label="authors"
        meaning="GitHub accounts with a proof of their own of at least one of these facts."
      />
    </ul>
  )
}

interface FigureProps {
  value: ReactNode
  label: string
  meaning: string
}

function Figure({ value, label, meaning }: FigureProps) {
  return (
    <li className="surface p-5">
      <p className="leading-tight">
        <strong className="block text-[34px] leading-none font-title text-brand-text">
          {value}
        </strong>{" "}
        <span className="block pt-1.5 font-semibold">{label}</span>
      </p>
      <p className="pt-1.5 text-[13.5px] leading-snug text-muted-foreground">
        {meaning}
      </p>
    </li>
  )
}

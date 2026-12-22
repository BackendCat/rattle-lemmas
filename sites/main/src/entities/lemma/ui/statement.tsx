import { breakAtRelation, splitStatement } from "@site/shared/lemma"

import { cn } from "@/shared/lib/utils"

type StatementProps = {
  statement: string | null
}

// What a lemma asks for on a quiet line, what it gives on a loud one.
export function Statement({ statement }: StatementProps) {
  if (statement === null)
    return (
      <p className="text-soft-foreground">
        Statement withheld: its source licence does not allow copying.
      </p>
    )

  const sequent = splitStatement(statement)
  const sides = sequent ? breakAtRelation(sequent.conclusion) : [statement]
  const size = rowSize(sides.join(" ").length)

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {sequent?.context.length ? (
        <ul
          aria-label="Given"
          className="flex flex-wrap gap-x-3 font-mono text-[13.5px] leading-6"
        >
          {sequent.context.map(({ text, binder }, index) => (
            <li
              key={index}
              className={
                binder ? "text-muted-foreground" : "text-soft-foreground"
              }
            >
              {text}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex min-w-0 gap-2.5">
        <span
          aria-hidden
          className={cn("font-mono text-brand-text select-none", size)}
        >
          {"\u22a2"}
        </span>
        <code className={cn("min-w-0 font-semibold", size)}>
          <span className="sr-only select-none">Concludes </span>
          {sides.map((side, index) => (
            <span key={index}>
              {index ? " " : null}
              <span className="inline-block">{side}</span>
            </span>
          ))}
        </code>
      </div>
    </div>
  )
}

function rowSize(length: number) {
  if (length <= 240) return "text-[15px] leading-6 sm:text-[16px] sm:leading-7"
  return "text-[13.5px] leading-6"
}

import { breakAtRelation, sourceUrl, splitStatement } from "@site/shared/lemma"
import type { LemmaSource } from "@site/shared/lemma"
import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

export const SequentSize = {
  ROW: "row",
  HERO: "hero",
} as const
export type SequentSize = (typeof SequentSize)[keyof typeof SequentSize]

type SequentProps = {
  statement: string | null
  size?: SequentSize
  // Background class of the turnstile.
  line?: string
  source?: LemmaSource | undefined
  children?: ReactNode
  className?: string
}

// A lemma as a sequent: what it asks for, a turnstile, what it gives. Stems
// stand at the same place in every row, so conclusions share one left edge.
export function Sequent({
  statement,
  size = SequentSize.ROW,
  line = "bg-line",
  source,
  children,
  className,
}: SequentProps) {
  const sequent = statement === null ? undefined : splitStatement(statement)
  const hero = size === SequentSize.HERO

  return (
    <div className={cn("axis-grid", className)}>
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-(--given) w-(--stem) rounded-full",
          line
        )}
      />
      <div
        className={cn(
          "axis-given font-mono lg:text-right",
          hero
            ? "pb-3 text-[16px] leading-7 lg:pt-1.5 lg:pb-0 lg:text-[17px]"
            : "pb-1 text-[14px] leading-6 lg:pt-1.5 lg:pb-0 lg:text-[15px]"
        )}
      >
        {sequent ? (
          <ul aria-label="Given">
            {sequent.context.map(({ text, binder }, index) => (
              <li
                key={index}
                className={binder ? "text-muted-foreground" : undefined}
              >
                {text}
              </li>
            ))}
          </ul>
        ) : null}
        {statement !== null && !sequent ? (
          <span className="font-sans text-[15px] text-muted-foreground">
            Premises and conclusion together
          </span>
        ) : null}
      </div>
      <div className="axis-wanted">
        <div className="relative">
          <span
            aria-hidden
            className={cn(
              "absolute right-full mr-2.5 h-(--stem) w-[calc(var(--reach)-0.625rem)] rounded-r-full lg:mr-5 lg:w-[calc(var(--reach)-1.25rem)]",
              hero ? "top-1/2 -translate-y-1/2" : "top-4 lg:top-[17px]",
              line
            )}
          />
          {statement === null ? (
            <p>
              Statement withheld: its source licence does not allow copying.{" "}
              {source ? (
                <a className="prose-link" href={sourceUrl(source)}>
                  Read it at the source
                </a>
              ) : null}
            </p>
          ) : (
            <Conclusion
              sides={
                sequent ? breakAtRelation(sequent.conclusion) : [statement]
              }
              hero={hero}
            />
          )}
        </div>
        {children}
      </div>
    </div>
  )
}

type ConclusionProps = {
  sides: string[]
  hero: boolean
}

function Conclusion({ sides, hero }: ConclusionProps) {
  const { length } = sides.join(" ")
  return (
    <code
      className={cn(
        "block font-semibold",
        hero ? heroSize(length) : rowSize(length)
      )}
    >
      <span className="sr-only select-none">Concludes </span>
      {sides.map((side, index) => (
        <span key={index}>
          {index ? " " : null}
          <span className="inline-block">{side}</span>
        </span>
      ))}
    </code>
  )
}

function rowSize(length: number) {
  if (length <= 100) return "text-[19px] leading-8 lg:text-[24px] lg:leading-9"
  if (length <= 240) return "text-[16px] leading-7 lg:text-[18px]"
  return "text-[14px] leading-6 lg:text-[15px]"
}

function heroSize(length: number) {
  if (length <= 60)
    return "text-[20px] leading-[1.5] lg:text-[36px] lg:leading-[1.35]"
  if (length <= 160)
    return "text-[18px] leading-[1.5] lg:text-[28px] lg:leading-[1.45]"
  return "text-[15px] leading-relaxed lg:text-[18px]"
}

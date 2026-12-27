import { breakAtRelation, sourceUrl, splitStatement } from "@site/shared/lemma"
import type { LemmaSource } from "@site/shared/lemma"
import type { CSSProperties } from "react"

import { cn } from "@/shared/lib/utils"

import { AnttCode } from "./antt-code"

export const StatementSize = {
  ROW: "ROW",
  HERO: "HERO",
} as const
export type StatementSize = (typeof StatementSize)[keyof typeof StatementSize]

// Width of one letter of AnTT Mono, in ems.
const MONO_ADVANCE = 0.6
const CROWDED_CONTEXT = 6

interface StatementProps {
  statement: string | null
  size?: StatementSize
  source?: LemmaSource | undefined
  // Omit variable declarations on brief rows, keeping every premise.
  brief?: boolean
}

// What a lemma asks for on a quiet line, what it gives on a loud one.
export function Statement({
  statement,
  size = StatementSize.ROW,
  source,
  brief = false,
}: StatementProps) {
  if (statement === null)
    return (
      <p className="text-soft-foreground">
        Statement withheld: its source licence does not allow copying.{" "}
        {source ? (
          <a className="prose-link" href={sourceUrl(source)}>
            Read it at the source
          </a>
        ) : null}
      </p>
    )

  const sequent = splitStatement(statement)
  const sides = sequent ? breakAtRelation(sequent.conclusion) : [statement]
  const { length } = sides.join(" ")
  const hero = size === StatementSize.HERO

  const context = sequent?.context.filter(({ binder }) => !brief || !binder)
  const crowded = (context?.length ?? 0) > CROWDED_CONTEXT

  return (
    <div className={cn("flex min-w-0 flex-col gap-1", hero && "@container")}>
      {context?.length ? (
        <ul
          aria-label="Given"
          className={cn(
            "flex flex-wrap gap-x-3 font-mono",
            hero
              ? "text-[15px] leading-7 lg:text-[16px]"
              : "text-[13.5px] leading-6"
          )}
        >
          {context.map(({ text, binder }, index) => (
            <li
              key={index}
              className={cn(
                binder ? "text-muted-foreground" : "text-soft-foreground",
                // Many premises read as a list, one to a line.
                hero && crowded && !binder && "basis-full"
              )}
            >
              {binder && !hero ? (
                text
              ) : (
                <AnttCode text={text} context={statement} />
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <div
        className="flex min-w-0 gap-[0.6em]"
        style={hero ? heroStyle(length) : undefined}
      >
        <span aria-hidden className="text-brand-text select-none">
          <span
            className={cn(
              "font-mono",
              hero ? "leading-[1.45]" : rowSize(length)
            )}
          >
            {"\u22a2"}
          </span>
        </span>
        <code
          className={cn(
            "min-w-0 font-semibold",
            hero ? "leading-[1.45]" : rowSize(length)
          )}
        >
          <span className="sr-only select-none">Concludes </span>
          {sides.map((side, index) => (
            <span key={index}>
              {index ? " " : null}
              <span className="inline-block">
                <AnttCode text={side} context={statement} />
              </span>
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

// One line when it can be: the type shrinks to the width, down to the size of
// running text, and only then does the statement break before its relation.
function heroStyle(length: number): CSSProperties {
  if (length > 160) return { fontSize: length > 400 ? 15 : 16 }
  const oneLine = `calc(100cqw / ${((length + 2.5) * MONO_ADVANCE).toFixed(2)})`
  return { fontSize: `clamp(16px, max(${oneLine}, min(2.2cqw, 18px)), 26px)` }
}

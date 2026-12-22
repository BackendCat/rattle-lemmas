import { breakAtRelation, sourceUrl, splitStatement } from "@site/shared/lemma"
import type { LemmaSource } from "@site/shared/lemma"
import { TEST_ID } from "@site/shared/config"

import { cn } from "@/shared/lib/utils"

type SequentProps = {
  statement: string | null
  source: LemmaSource | undefined
}

// A lemma drawn as a sequent on the snake's field: what it asks for, the
// turnstile, what it gives. On a phone the premises stand over the conclusion.
// A statement that cannot be split safely is shown whole.
export function Sequent({ statement, source }: SequentProps) {
  const sequent = statement === null ? undefined : splitStatement(statement)
  const premises = sequent?.context ?? []
  return (
    <div
      data-testid={TEST_ID.LEMMA_SEQUENT}
      className={cn(
        "grid min-w-0 rounded-[1.75rem] bg-field px-5 py-7 text-on-field sm:px-8 lg:rounded-[2rem] lg:py-11 lg:pr-12 lg:pl-10",
        premises.length &&
          "lg:grid-cols-[fit-content(38%)_minmax(0,1fr)] lg:gap-x-8"
      )}
    >
      {premises.length ? (
        <ul
          aria-label="Given"
          className="min-w-0 self-center pb-4 font-mono text-[15px] leading-7 lg:pb-0 lg:text-right lg:text-[17px]"
        >
          {premises.map(({ text, binder }, index) => (
            <li key={index} className={binder ? "text-on-field/75" : undefined}>
              {text}
            </li>
          ))}
        </ul>
      ) : null}
      {statement !== null && !sequent ? (
        <div className="min-w-0">
          <p className="pb-3 text-[14.5px] text-on-field/85">
            Premises and conclusion together
          </p>
          <code className="block text-[14.5px] leading-relaxed lg:text-[17px]">
            {statement}
          </code>
        </div>
      ) : (
        <div className="relative flex min-w-0 items-center py-4 pl-11 sm:pl-16 lg:min-h-26 lg:py-5 lg:pl-24">
          <Turnstile />
          {sequent ? (
            <Conclusion text={sequent.conclusion} />
          ) : (
            <Withheld source={source} />
          )}
        </div>
      )}
    </div>
  )
}

function Turnstile() {
  return (
    <span aria-hidden>
      <span className="absolute inset-y-0 left-0 w-1.5 rounded-full bg-snake lg:w-2" />
      <span className="absolute top-1/2 left-0 h-1.5 w-7 -translate-y-1/2 rounded-full bg-snake sm:w-11 lg:h-2 lg:w-17" />
    </span>
  )
}

function Withheld({ source }: Pick<SequentProps, "source">) {
  return (
    <p className="text-[17px]">
      Statement withheld: its source licence does not allow copying.{" "}
      {source ? (
        <a className="underline underline-offset-4" href={sourceUrl(source)}>
          Read it at the source
        </a>
      ) : null}
    </p>
  )
}

function Conclusion({ text }: { text: string }) {
  return (
    <code
      className={cn("block min-w-0 font-semibold", conclusionSize(text.length))}
    >
      <span className="sr-only select-none">Concludes </span>
      {breakAtRelation(text).map((side, index) => (
        <span key={index}>
          {index ? " " : null}
          <span className="inline-block">{side}</span>
        </span>
      ))}
    </code>
  )
}

function conclusionSize(length: number) {
  if (length <= 60)
    return "text-[20px] leading-[1.5] lg:text-[34px] lg:leading-[1.35]"
  if (length <= 160)
    return "text-[18px] leading-[1.5] lg:text-[25px] lg:leading-[1.45]"
  return "text-[14.5px] leading-relaxed lg:text-[17px]"
}

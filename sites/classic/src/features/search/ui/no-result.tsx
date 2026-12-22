import { REPOSITORY_URL, TEST_ID } from "@site/shared/config"
import { CHECK_COMMAND } from "@site/shared/lemma"
import { goalNames } from "@site/shared/search"
import { useState } from "react"
import type { FormEvent, ReactNode } from "react"

import { Button } from "@/shared/ui/shadcn/button"
import { CopyField } from "@/shared/ui/copy-field"

const ISSUE_URL = `${REPOSITORY_URL}/issues/new?template=missing.yml`

type NoResultProps = {
  text: string
  onTryUses: (names: string) => void
}

export function NoResult({ text, onTryUses }: NoResultProps) {
  const [terms, setTerms] = useState(() => goalNames(text).join(" "))
  const issueWithGoal = `${ISSUE_URL}&goal=${encodeURIComponent(text)}`

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (terms.trim()) onTryUses(terms.trim())
  }

  return (
    <div
      data-testid={TEST_ID.NO_RESULT}
      className="flex flex-col gap-10 px-2.5 py-7 lg:px-5 lg:py-9"
    >
      <Option
        title="Search by definitions"
        note="Taken from your goal. Remove generic ones such as List."
      >
        <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
          <label htmlFor="definition-terms" className="sr-only">
            Definitions from your goal
          </label>
          <input
            id="definition-terms"
            value={terms}
            onChange={(event) => setTerms(event.target.value)}
            spellCheck={false}
            className="h-11 min-w-0 flex-1 rounded-full bg-foreground/6 px-5 font-mono text-[15px]"
          />
          <Button
            type="submit"
            variant="secondary"
            className="h-11 rounded-full px-5 text-[15px] font-medium"
          >
            Search definitions
          </Button>
        </form>
      </Option>
      <Option title="Try grind" note="As the proof body, then check.">
        <div className="grid gap-2 md:grid-cols-2">
          <CopyField label="proof body" text="grind" />
          <CopyField label="check command" prompt="$" text={CHECK_COMMAND} />
        </div>
      </Option>
      <Option title="Prove it locally">
        <p className="text-muted-foreground">
          AnTT tactics do no induction. Facts about lists and numbers often need
          a short inductive proof.
        </p>
      </Option>
      <Option title="Report a missing lemma">
        <p className="text-muted-foreground">
          <a
            className="font-semibold text-foreground prose-link"
            href={ISSUE_URL}
            target="_blank"
            rel="noreferrer"
          >
            Open a blank issue
          </a>{" "}
          or{" "}
          <a
            className="text-foreground prose-link"
            href={issueWithGoal}
            target="_blank"
            rel="noreferrer"
          >
            one with this search text
          </a>
          . The issue is public and the link stays in your browser history.
        </p>
      </Option>
    </div>
  )
}

type OptionProps = {
  title: string
  note?: string
  children: ReactNode
}

function Option({ title, note, children }: OptionProps) {
  return (
    <section className="axis-grid gap-y-3">
      <header className="axis-given lg:pt-2">
        <h3 className="text-[18px] leading-tight font-title">{title}</h3>
        {note ? <p className="mt-1.5 text-muted-foreground">{note}</p> : null}
      </header>
      <div className="axis-wanted lg:self-center">{children}</div>
    </section>
  )
}

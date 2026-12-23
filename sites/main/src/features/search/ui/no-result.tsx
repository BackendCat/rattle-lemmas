import { REPOSITORY_URL, TEST_ID } from "@site/shared/config"
import { CHECK_COMMAND } from "@site/shared/lemma"
import { goalNames } from "@site/shared/search"
import { useState } from "react"
import type { FormEvent, ReactNode } from "react"

import { Button } from "@/shared/ui/shadcn/button"
import { CodeLanguage } from "@/shared/lib/code-tokens"
import { CopyField } from "@/shared/ui/copy-field"

const ISSUE_URL = `${REPOSITORY_URL}/issues/new?template=missing.yml`

interface NoResultProps {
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
    <div data-testid={TEST_ID.NO_RESULT} className="flex flex-col gap-2.5">
      <Option
        title="Search by definitions"
        note="These come from your goal. Remove the common ones, such as List."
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
            className="h-11 min-w-0 flex-1 rounded-full bg-background px-5 font-mono text-[15px]"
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
      <Option
        title="Try grind"
        note="Use it as the whole proof, then run the checker."
      >
        <div className="grid gap-2 md:grid-cols-2">
          <CopyField label="proof body" text="grind" />
          <CopyField
            label="check command"
            prompt="$"
            language={CodeLanguage.SHELL}
            text={CHECK_COMMAND}
          />
        </div>
      </Option>
      <Option title="Prove it by induction">
        <p className="text-soft-foreground">
          AnTT tactics do no induction, so a fact about lists or numbers often
          needs a short proof by hand.
        </p>
      </Option>
      <Option title="Report a missing lemma">
        <p className="text-soft-foreground">
          <a
            className="prose-link"
            href={ISSUE_URL}
            target="_blank"
            rel="noreferrer"
          >
            Open a blank issue
          </a>{" "}
          or{" "}
          <a
            className="prose-link"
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

interface OptionProps {
  title: string
  note?: string
  children: ReactNode
}

function Option({ title, note, children }: OptionProps) {
  return (
    <section className="surface p-5 sm:p-6">
      <h3 className="text-[17.5px] leading-tight font-title">{title}</h3>
      {note ? <p className="mt-1 text-soft-foreground">{note}</p> : null}
      <div className="pt-3.5">{children}</div>
    </section>
  )
}

import { TEST_ID } from "@site/shared/config"
import { LemmaKind, importsOf, lemmaSlug } from "@site/shared/lemma"
import type { Lemma } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import {
  AnttCode,
  AnttField,
  KIND_COPY,
  ModuleParametersNote,
} from "@/entities/lemma"
import { LINK_BUTTON } from "@/shared/ui/pill"

interface AnswerProps {
  lemma: Lemma
}

// The line a returning reader came for, right under the statement.
export function Answer({ lemma }: AnswerProps) {
  const { kind, examples, instead, moduleParameters } = lemma
  const imports = importsOf(lemma)
  if (kind === LemmaKind.TACTIC)
    return <AnttField loud label="complete example" text={examples[0]} />
  if (!imports.length) return <NoImport lemma={lemma} />

  return (
    <div className="flex flex-col gap-3">
      {instead ? (
        <div className="text-soft-foreground">
          <p>
            Import this one instead: <LemmaLink id={instead.id} />
          </p>
          {instead.statement ? (
            <code className="mt-2 block text-[14.5px] text-foreground">
              <AnttCode text={instead.statement} />
            </code>
          ) : null}
        </div>
      ) : null}
      <AnttField
        loud
        testId={TEST_ID.LEMMA_IMPORT}
        label="import line"
        text={imports.join("\n")}
      />
      {moduleParameters ? (
        <ModuleParametersNote parameters={moduleParameters} />
      ) : null}
    </div>
  )
}

function LemmaLink({ id }: { id: string }) {
  return (
    <Link
      to="/lemma/$slug/"
      params={{ slug: lemmaSlug(id) }}
      className="font-mono text-[14.5px] prose-link"
    >
      {id}
    </Link>
  )
}

function NoImport({ lemma }: AnswerProps) {
  const { kind, related, statement } = lemma
  return (
    <div className="flex max-w-[44rem] flex-col gap-3 text-soft-foreground">
      <p>{KIND_COPY[kind].next}</p>
      {related ? (
        <p>
          A related lemma you can import: <LemmaLink id={related} />
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        {statement ? (
          <Link
            to="/"
            search={{ q: statement, as: "goal" }}
            className={LINK_BUTTON}
          >
            Look for one you can import
          </Link>
        ) : null}
        <a href="#sources" className={LINK_BUTTON}>
          See who proved it
        </a>
      </p>
    </div>
  )
}

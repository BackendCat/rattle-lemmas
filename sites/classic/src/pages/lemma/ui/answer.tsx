import { TEST_ID } from "@site/shared/config"
import { importsOf } from "@site/shared/lemma"
import type { Lemma } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import { KIND_COPY, LemmaLink, ModuleParametersNote } from "@/entities/lemma"
import { CopyField } from "@/shared/ui/copy-field"

type AnswerProps = {
  lemma: Lemma
}

// The line a returning reader came for, right under the statement.
export function Answer({ lemma }: AnswerProps) {
  const { kind, examples, instead, moduleParameters } = lemma
  const imports = importsOf(lemma)
  if (kind === "tactic")
    return <CopyField label="complete example" text={examples[0]} />
  if (!imports.length) return <NoImport lemma={lemma} />

  return (
    <div className="flex flex-col gap-3">
      {instead ? (
        <div className="flex flex-col gap-1.5">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-semibold">Import this one instead</span>
            <LemmaLink id={instead.id} />
          </p>
          {instead.statement ? (
            <code className="text-[14px]">{instead.statement}</code>
          ) : null}
        </div>
      ) : null}
      <CopyField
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

function NoImport({ lemma }: AnswerProps) {
  const { kind, related, statement } = lemma
  return (
    <div className="flex max-w-[44rem] flex-col gap-3">
      <p>{KIND_COPY[kind].next}</p>
      {related ? (
        <p>
          A related lemma you can import: <LemmaLink id={related} />
        </p>
      ) : null}
      <p className="flex flex-wrap gap-x-6 gap-y-2 font-semibold">
        {statement ? (
          <Link
            to="/"
            search={{ q: statement, as: "goal" }}
            className="prose-link"
          >
            Search for a public equivalent
          </Link>
        ) : null}
        <a href="#sources" className="prose-link">
          Read the sources
        </a>
      </p>
    </div>
  )
}

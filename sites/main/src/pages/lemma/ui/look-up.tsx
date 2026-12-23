import { SITE_ORIGIN } from "@site/shared/config"
import { followUp, lemmaJsonPath, pageSlug } from "@site/shared/lemma"
import type { Lemma } from "@site/shared/lemma"

import { AnttCode } from "@/entities/lemma"
import { CodeLanguage } from "@/shared/lib/code-tokens"
import { CopyLine } from "@/shared/ui/copy-field"

interface LookUpProps {
  lemma: Lemma
}

export function LookUp({ lemma }: LookUpProps) {
  const { statement, evidence } = lemma
  const slug = pageSlug(lemma)
  const id = evidence?.id ?? lemma.id
  return (
    <div className="flex flex-col gap-4">
      <CopyLine
        title="Link to this page"
        text={`${SITE_ORIGIN}/lemma/${slug}/`}
      />
      {statement ? (
        <CopyLine
          title="Whole statement"
          text={statement}
          code={<AnttCode text={statement} />}
        />
      ) : null}
      <CopyLine
        title="Terminal command"
        language={CodeLanguage.SHELL}
        text={followUp("show", "--", id)}
      />
      <CopyLine
        title="Arguments for show_lemma"
        language={CodeLanguage.JSON}
        text={JSON.stringify({ id })}
      />
      <a className="self-start prose-link" href={lemmaJsonPath(slug)}>
        This lemma as JSON
      </a>
    </div>
  )
}

import { CLASSIC_BASE, SITE_ORIGIN } from "@site/shared/config"
import { followUp, lemmaJsonPath, pageSlug } from "@site/shared/lemma"
import type { Lemma } from "@site/shared/lemma"

import { CopyField } from "@/shared/ui/copy-field"

type LookUpProps = {
  lemma: Lemma
}

export function LookUp({ lemma }: LookUpProps) {
  const { statement, evidence } = lemma
  const slug = pageSlug(lemma)
  const id = evidence?.id ?? lemma.id
  return (
    <div className="flex flex-col gap-5">
      {statement ? (
        <CopyField
          bare
          caption="Statement, as written"
          label="statement"
          text={statement}
        />
      ) : null}
      <CopyField
        bare
        caption="In a terminal, Node 22 or later"
        label="terminal command"
        prompt="$"
        text={followUp("show", "--", id)}
      />
      <CopyField
        bare
        caption="MCP arguments for show_lemma"
        label="MCP arguments"
        text={JSON.stringify({ id })}
      />
      <CopyField
        bare
        caption="This page"
        label="page link"
        text={`${SITE_ORIGIN}${CLASSIC_BASE}lemma/?id=${slug}`}
      />
      <p className="flex flex-wrap gap-x-6 gap-y-2 font-semibold">
        <a className="prose-link" href={`/lemma/${slug}/`}>
          This lemma in the main design
        </a>
        <a className="prose-link" href={lemmaJsonPath(slug)}>
          This lemma as JSON
        </a>
      </p>
    </div>
  )
}

import { TEST_ID } from "@site/shared/config"
import { MIN_TOP_AUTHORS, lemmaSlug } from "@site/shared/lemma"
import type { TopLemma } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import { KIND_COPY, LemmaRow, ModuleParametersNote } from "@/entities/lemma"
import { SECTIONS } from "@/shared/config/sections"
import { CopyField } from "@/shared/ui/copy-field"
import { PageHeading } from "@/shared/ui/page-heading"
import { SectionTile } from "@/shared/ui/section-tile"

type TopPageProps = {
  lemmas: TopLemma[]
}

export function TopPage({ lemmas }: TopPageProps) {
  return (
    <>
      <PageHeading
        title="Top lemmas"
        tile={<SectionTile icon={SECTIONS.TOP.icon} />}
      >
        What people keep proving again, and what to use instead. The number is
        how many GitHub accounts have a proof of their own: an account counts
        once, and some may have copied from each other.
      </PageHeading>
      <ol className="flex flex-col gap-2.5">
        {lemmas.map((lemma) => (
          <li key={lemma.id} data-testid={TEST_ID.TOP_ROW}>
            <LemmaRow lemma={lemma} lead={<Count authors={lemma.authors} />}>
              <div className="flex flex-col gap-2 pt-2">
                <Use lemma={lemma} />
              </div>
            </LemmaRow>
          </li>
        ))}
      </ol>
      <p className="px-1 pt-6 text-soft-foreground">
        These are the lemmas with {MIN_TOP_AUTHORS} authors or more.{" "}
        <Link to="/browse/" className="prose-link">
          The catalog has the rest
        </Link>
        , in the same order.
      </p>
    </>
  )
}

function Count({ authors }: { authors: number }) {
  return (
    <p className="min-w-11 text-center sm:min-w-16">
      <span className="block text-[30px] leading-none font-title text-brand-text sm:text-[40px]">
        {authors}
      </span>
      <span className="text-[12.5px] text-muted-foreground sm:text-[13.5px]">
        authors
      </span>
    </p>
  )
}

function Use({ lemma }: { lemma: TopLemma }) {
  const { kind, paste, instead, moduleParameters } = lemma
  if (!paste)
    return <p className="text-muted-foreground">{KIND_COPY[kind].next}</p>
  return (
    <>
      {instead ? (
        <p className="text-soft-foreground">
          Import this one instead:{" "}
          <Link
            to="/lemma/$slug/"
            params={{ slug: lemmaSlug(instead) }}
            className="font-mono text-[14.5px] prose-link"
          >
            {instead}
          </Link>
        </p>
      ) : null}
      <CopyField label={`what to paste for ${lemma.name}`} text={paste} />
      {moduleParameters ? (
        <ModuleParametersNote parameters={moduleParameters} brief />
      ) : null}
    </>
  )
}

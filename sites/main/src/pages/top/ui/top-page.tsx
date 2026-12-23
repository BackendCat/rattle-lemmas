import { TEST_ID } from "@site/shared/config"
import { MIN_TOP_AUTHORS, lemmaSlug } from "@site/shared/lemma"
import type { RepeatedFacts, TopLemma } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import {
  AnttField,
  KIND_COPY,
  LemmaRow,
  ModuleParametersNote,
} from "@/entities/lemma"
import { SECTIONS } from "@/shared/config/sections"
import { PageHeading } from "@/shared/ui/page-heading"
import { PageTile } from "@/shared/ui/page-tile"

import { answerOf } from "../lib/answer-of"
import { RepeatedStrip } from "./repeated-strip"

interface TopPageProps {
  lemmas: TopLemma[]
  repeated: RepeatedFacts
}

export function TopPage({ lemmas, repeated }: TopPageProps) {
  return (
    <>
      <PageHeading
        title="Top lemmas"
        tile={<PageTile icon={SECTIONS.TOP.icon} />}
      >
        What people keep proving again, and what to use instead. The number is
        how many GitHub accounts have a proof of their own: an account counts
        once, and some may have copied from each other.
      </PageHeading>
      <RepeatedStrip repeated={repeated} />
      <ol className="flex flex-col gap-2.5">
        {lemmas.map((lemma) => (
          <li key={lemma.id} data-testid={TEST_ID.TOP_ROW}>
            <LemmaRow lemma={lemma} lead={<Lead lemma={lemma} />}>
              <div className="flex flex-col gap-2 pt-2">
                <p className="text-[14.5px] font-semibold first-letter:uppercase sm:hidden">
                  {answerOf(lemma)}
                </p>
                <Use lemma={lemma} />
              </div>
            </LemmaRow>
          </li>
        ))}
      </ol>
      <p className="px-1 pt-6 text-soft-foreground">
        These are the lemmas with {MIN_TOP_AUTHORS} authors or more.{" "}
        <Link to="/" className="prose-link">
          The catalog has the rest
        </Link>
        , in the same order.
      </p>
    </>
  )
}

// The narrow column of a phone has no room for the words, so there they stand
// above the answer.
function Lead({ lemma }: { lemma: TopLemma }) {
  return (
    <div className="flex flex-col items-center gap-2.5 sm:w-28">
      <Count lemma={lemma} />
      <p className="text-center text-[13px] leading-tight text-balance text-soft-foreground max-sm:hidden">
        {answerOf(lemma)}
      </p>
    </div>
  )
}

// Leads to the list of the proofs.
function Count({ lemma }: { lemma: TopLemma }) {
  return (
    <Link
      to="/lemma/$slug/"
      params={{ slug: lemmaSlug(lemma.id) }}
      hash="sources"
      title="See who proved it and where"
      className="group min-w-11 text-center sm:min-w-16"
    >
      <span className="block text-[30px] leading-none font-title text-brand-text sm:text-[40px]">
        {lemma.authors}
      </span>
      <span className="text-[12.5px] text-muted-foreground underline decoration-muted-foreground/45 underline-offset-3 group-hover:text-foreground group-hover:decoration-current sm:text-[13.5px]">
        authors
      </span>
    </Link>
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
          {instead.startsWith("tactic.")
            ? "Paste this proof instead:"
            : "Import this one instead:"}{" "}
          <Link
            to="/lemma/$slug/"
            params={{ slug: lemmaSlug(instead) }}
            className="font-mono text-[14.5px] prose-link"
          >
            {instead}
          </Link>
        </p>
      ) : null}
      <AnttField label={`what to paste for ${lemma.name}`} text={paste} />
      {moduleParameters ? (
        <ModuleParametersNote parameters={moduleParameters} brief />
      ) : null}
    </>
  )
}

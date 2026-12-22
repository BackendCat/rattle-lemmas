import { TEST_ID } from "@site/shared/config"
import { lemmaSlug, lemmaTitle, moduleOf, readLemma } from "@site/shared/lemma"
import type { Lemma } from "@site/shared/lemma"
import { DataState, useData, useHydrated } from "@site/shared/react"
import { Link } from "@tanstack/react-router"
import { useEffect } from "react"

import {
  CheckMark,
  KIND_VISUAL,
  KindTag,
  Sequent,
  SequentSize,
} from "@/entities/lemma"
import { NotFoundPage } from "@/pages/not-found"
import { Section } from "@/shared/ui/section"
import { Waiting } from "@/shared/ui/waiting"

import { Answer } from "./answer"
import { LookUp } from "./look-up"
import { Provenance } from "./provenance"
import { SetupSteps } from "./setup-steps"

type LemmaPageProps = {
  slug: string | undefined
}

export function LemmaPage({ slug }: LemmaPageProps) {
  // The prerendered page names no lemma; hydrate it as it is.
  const hydrated = useHydrated()
  if (!hydrated) return <Waiting failure={undefined} />
  if (!slug) return <NotFoundPage />
  return <LoadedLemma slug={slug} />
}

function LoadedLemma({ slug }: { slug: string }) {
  const data = useData(slug, () => readLemma(slug))
  const title =
    data.state === DataState.READY ? lemmaTitle(data.value) : undefined

  useEffect(() => {
    if (title) document.title = `${title} - rattle-lemmas`
  }, [title])

  switch (data.state) {
    case DataState.READY:
      return <LemmaArticle lemma={data.value} slug={slug} />
    case DataState.MISSING:
      return <NotFoundPage requested={slug} />
    default:
      return <Waiting failure={"message" in data ? data.message : undefined} />
  }
}

type LemmaArticleProps = {
  lemma: Lemma
  slug: string
}

function LemmaArticle({ lemma, slug }: LemmaArticleProps) {
  const { id, kind, checked, statement, evidence, uses, sources } = lemma
  const module = moduleOf(lemma)

  return (
    <article className="flex min-w-0 flex-col gap-14">
      <div>
        <div className="axis-grid">
          <nav
            aria-label="Breadcrumb"
            className="axis-given flex flex-wrap content-start items-baseline gap-x-2 pt-6 text-muted-foreground lg:row-start-1 lg:pt-12"
          >
            <Link
              to="/browse/"
              search={{ kind }}
              className="hover:text-foreground hover:underline"
            >
              {kind}
            </Link>
            {module ? (
              <>
                <span aria-hidden>/</span>
                <Link
                  to="/browse/"
                  search={{ kind, module: lemmaSlug(module) }}
                  className="hover:text-foreground hover:underline"
                >
                  {module}
                </Link>
              </>
            ) : null}
          </nav>
          <header className="axis-wanted pt-2 pb-6 lg:row-start-1 lg:pt-9 lg:pb-8">
            <h1
              data-testid={TEST_ID.LEMMA_TITLE}
              className="text-[28px] leading-tight font-title [overflow-wrap:anywhere] lg:text-[36px]"
            >
              {lemmaTitle(lemma)}
            </h1>
            <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <KindTag kind={kind} />
              <CheckMark checked={checked} kind={kind} />
              <code className="text-[14px] text-muted-foreground">{id}</code>
            </div>
          </header>
        </div>
        <div className="panel lg:py-9" data-testid={TEST_ID.LEMMA_SEQUENT}>
          <Sequent
            statement={statement}
            size={SequentSize.HERO}
            line={KIND_VISUAL[kind].fill}
            source={sources.at(0)}
            className="[--stem:3px]"
          >
            <div className="pt-6">
              <Answer lemma={lemma} />
            </div>
          </Sequent>
        </div>
      </div>

      <SetupSteps lemma={lemma} />

      {evidence ? (
        <Section title="What people proved by hand">
          <code className="block text-[16px] font-semibold">
            {evidence.statement ?? "Statement withheld by its licence."}
          </code>
          <p className="pt-2 text-muted-foreground">
            {evidence.warning} Record <code>{evidence.id}</code>.
          </p>
        </Section>
      ) : null}

      <Section title="Where it comes from" id="sources">
        <Provenance lemma={lemma} />
      </Section>

      {uses.length ? (
        <Section title="What the statement uses">
          <ul
            aria-label="Definitions"
            className="flex flex-wrap gap-x-6 gap-y-1"
          >
            {uses.map((name) => (
              <li key={name}>
                <code className="text-[14px]">{name}</code>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Look up or share">
        <LookUp lemma={lemma} slug={slug} />
      </Section>
    </article>
  )
}

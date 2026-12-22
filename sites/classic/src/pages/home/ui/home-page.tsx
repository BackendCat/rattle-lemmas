import { USING_URL } from "@site/shared/config"
import { LemmaKind } from "@site/shared/lemma"
import type { Manifest } from "@site/shared/lemma"
import { QueryMode } from "@site/shared/search"
import { Link } from "@tanstack/react-router"
import type { MouseEvent, ReactNode } from "react"

import {
  CHECK_MEANING,
  CheckPill,
  CheckState,
  KIND_COPY,
  KindTag,
} from "@/entities/lemma"
import { SEARCH_INPUT_ID, SearchPanel } from "@/features/search"
import type { SearchParts } from "@/features/search"
import { cn } from "@/shared/lib/utils"
import { Section } from "@/shared/ui/section"

const EXAMPLES = [
  {
    text: "(a b : Bool) -> a && b = true -> b = true",
    kind: LemmaKind.TACTIC,
    answer: "grind",
  },
  {
    text: "length take",
    kind: LemmaKind.RATTLE,
    answer: "take-length",
  },
  {
    text: "drop_take_swap",
    kind: LemmaKind.LIBRARY,
    answer: "drop_take_swap",
  },
]

const HERO_ORDER = [
  LemmaKind.TACTIC,
  LemmaKind.LIBRARY,
  LemmaKind.RATTLE,
  LemmaKind.PRIVATE,
  LemmaKind.LINK_ONLY,
]

type HomePageProps = {
  manifest: Manifest
  text: string
  mode: QueryMode
  onSearch: (text: string, mode: QueryMode) => void
}

export function HomePage({ manifest, text, mode, onSearch }: HomePageProps) {
  function handleExample(
    event: MouseEvent<HTMLAnchorElement>,
    example: string
  ) {
    event.preventDefault()
    onSearch(example, QueryMode.AUTO)
    document.getElementById(SEARCH_INPUT_ID)?.focus()
  }

  return (
    <SearchPanel
      text={text}
      mode={mode}
      indexBytes={manifest.indexBytes}
      onChange={onSearch}
      frame={(parts, searching) => (
        <Hero
          parts={parts}
          searching={searching}
          counts={<Counts counts={manifest.kinds} />}
        />
      )}
      emptyState={<About manifest={manifest} onExample={handleExample} />}
    />
  )
}

type HeroProps = {
  parts: SearchParts
  searching: boolean
  counts: ReactNode
}

// The one saturated surface of the site is a sequent: what is already proved
// before the turnstile, the reader's goal on its bar. The box stays at one
// place in the tree while the panel comes and goes, so it keeps focus.
function Hero({ parts, searching, counts }: HeroProps) {
  const { box, modes, summary } = parts
  return (
    <section
      aria-label="Search"
      className={
        searching
          ? "pt-1 pb-1"
          : "panel bg-brand text-on-brand [--ring:var(--on-brand)] lg:py-12"
      }
    >
      <div className="axis-grid">
        {searching ? null : (
          <span
            aria-hidden
            className="absolute inset-y-0 left-(--given) w-1.5 rounded-full bg-on-brand lg:w-2.5"
          />
        )}
        <div className="axis-wanted">
          {searching ? null : (
            <div className="pt-1 pb-6 lg:pb-9">
              <h1 className="text-[33px] leading-[1.06] font-title text-balance sm:text-[46px] xl:text-[58px]">
                Has this lemma been proved already?
              </h1>
              <p className="mt-4 text-[17px] lg:text-[18px]">
                Type your goal. Get a proof to paste, an import, or a source to
                read.{" "}
                <a
                  className="font-medium underline decoration-2 underline-offset-4"
                  href={USING_URL}
                >
                  Getting started
                </a>
              </p>
              <noscript>
                <p className="mt-4">
                  Search needs JavaScript. Without it, use{" "}
                  <a
                    className="underline"
                    href={`${import.meta.env.BASE_URL}browse/`}
                  >
                    Browse
                  </a>{" "}
                  or the{" "}
                  <a className="underline" href={"/llms.txt"}>
                    JSON index
                  </a>
                  .
                </p>
              </noscript>
            </div>
          )}
          {box}
          {modes}
        </div>
        <div
          className={cn(
            "axis-given lg:row-start-1",
            searching ? "max-lg:pb-3" : "max-lg:pt-6 lg:pt-2"
          )}
        >
          {searching ? summary : counts}
        </div>
      </div>
    </section>
  )
}

function Counts({ counts }: { counts: Manifest["kinds"] }) {
  return (
    <ul aria-label="What is indexed" className="flex flex-col gap-3 lg:gap-4.5">
      {HERO_ORDER.map((kind) => (
        <li key={kind}>
          <Link
            to="/browse/"
            search={{ kind }}
            className="group flex items-baseline gap-x-3 lg:flex-col lg:items-end lg:text-right"
          >
            <span className="min-w-14 shrink-0 text-[20px] leading-tight font-title whitespace-nowrap lg:text-[24px]">
              {counts[kind].toLocaleString("en")}
            </span>
            <span className="group-hover:underline">
              {KIND_COPY[kind].meaning}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

type AboutProps = {
  manifest: Manifest
  onExample: (event: MouseEvent<HTMLAnchorElement>, text: string) => void
}

function About({ manifest, onExample }: AboutProps) {
  const { scan, families } = manifest
  return (
    <div className="flex flex-col gap-14 pt-4">
      <section aria-label="Examples" className="panel-rows">
        <ul>
          {EXAMPLES.map(({ text, kind, answer }, index) => (
            <li key={text}>
              <Link
                to="/"
                search={{ q: text }}
                onClick={(event) => onExample(event, text)}
                className="block panel-row py-4! hover:bg-foreground/5"
              >
                <span className="axis-grid items-center gap-y-2">
                  <span className="axis-given text-muted-foreground lg:text-right">
                    {index ? null : "For example"}
                  </span>
                  <span className="axis-wanted flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5">
                    <code className="text-[15px] lg:text-[17px]">{text}</code>
                    <span className="flex items-center gap-3">
                      <code className="text-[15px] text-muted-foreground">
                        {answer}
                      </code>
                      <KindTag kind={kind} className="lg:min-w-38" />
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <Section title="What the checks mean">
        <dl className="flex flex-col gap-4">
          {Object.values(CheckState).map((state) => (
            <div
              key={state}
              className="grid items-center gap-x-6 gap-y-1.5 sm:grid-cols-[10rem_minmax(0,1fr)]"
            >
              <dt>
                <CheckPill state={state} />
              </dt>
              <dd className="text-muted-foreground">{CHECK_MEANING[state]}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="Where the lemmas come from">
        <p className="max-w-[44rem] text-muted-foreground">
          Rattle itself, the lemmas and proofs in this package, and {families}{" "}
          statements that people proved by hand at least twice in public
          repositories. Scanned through {scan.through.slice(0, 10)}:{" "}
          {scan.repositoriesSeen.toLocaleString("en")} repositories seen,{" "}
          {scan.pending} pending.
        </p>
      </Section>
    </div>
  )
}

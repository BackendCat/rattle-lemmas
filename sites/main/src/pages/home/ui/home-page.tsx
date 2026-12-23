import { ANTT_URL } from "@site/shared/config"
import { LemmaKind } from "@site/shared/lemma"
import type { Manifest } from "@site/shared/lemma"
import { QueryMode } from "@site/shared/search"
import { Link } from "@tanstack/react-router"
import type { MouseEvent } from "react"

import { AnttCode } from "@/entities/lemma"
import { SearchPanel, focusSearch } from "@/features/search"
import type { SearchParts } from "@/features/search"
import { Snake } from "@/shared/ui/brand/snake"
import { CountUp } from "@/shared/ui/count-up"
import { Catalog } from "@/widgets/catalog"
import type { CatalogSearch } from "@/widgets/catalog"

import { WAYS } from "../config/ways"

const USABLE_KINDS = [LemmaKind.TACTIC, LemmaKind.RATTLE, LemmaKind.LIBRARY]

interface HomePageProps {
  manifest: Manifest
  text: string
  mode: QueryMode
  catalog: CatalogSearch
  onSearch: (text: string, mode: QueryMode) => void
}

export function HomePage({
  manifest,
  text,
  mode,
  catalog,
  onSearch,
}: HomePageProps) {
  function handleExample(
    event: MouseEvent<HTMLAnchorElement>,
    example: string
  ) {
    event.preventDefault()
    onSearch(example, QueryMode.AUTO)
    focusSearch()
  }

  return (
    <SearchPanel
      text={text}
      mode={mode}
      indexBytes={manifest.indexBytes}
      onChange={onSearch}
      frame={(parts, searching) => (
        <Hero parts={parts} searching={searching} manifest={manifest} />
      )}
      emptyState={
        <>
          <Ways onExample={handleExample} />
          <section aria-labelledby="catalog" className="pt-12">
            <h2 id="catalog" className="sr-only">
              Catalog
            </h2>
            <Catalog manifest={manifest} search={catalog} />
          </section>
        </>
      }
    />
  )
}

interface HeroProps {
  parts: SearchParts
  searching: boolean
  manifest: Manifest
}

// On narrow screens the figures and the snake stand side by side, and --inset
// centres the pair. The box stays at one place in the tree while the field
// comes and goes, so it keeps focus.
function Hero({ parts, searching, manifest }: HeroProps) {
  const { box, modes } = parts
  return (
    <section
      aria-label="Search"
      className={
        searching
          ? "pb-2"
          : "@container relative overflow-hidden rounded-[1.75rem] bg-field text-on-field [--inset:max(1.375rem,calc((100cqw-var(--pair))/2))] [--pair:27.5rem] [--ring:var(--snake)] sm:[--pair:33rem] md:grid md:grid-cols-[minmax(0,1fr)_38%] lg:grid-cols-[minmax(0,1fr)_44%] lg:rounded-[2rem]"
      }
    >
      <div
        className={
          searching ? "" : "relative z-1 px-5.5 pt-9 pb-6 lg:py-13 lg:pl-14"
        }
      >
        {searching ? null : (
          <div className="pb-6 lg:pb-7.5">
            <h1 className="max-w-[13ch] text-[36px] leading-[1.05] font-title sm:text-[46px] xl:text-[54px]">
              Has someone proved this already?
            </h1>
            <p className="mt-4 max-w-[34rem] text-[16.5px] lg:text-[17.5px]">
              Paste the goal you are stuck on. Get a lemma to import or a proof
              to paste into your Rattle project.
            </p>
            <noscript>
              <p className="mt-4">
                Search needs JavaScript. Without it, open{" "}
                <a className="underline" href="/browse/">
                  the catalog
                </a>
                .
              </p>
            </noscript>
          </div>
        )}
        {box}
        {searching ? <div className="pt-1">{modes}</div> : null}
        {searching ? null : <Figures manifest={manifest} />}
      </div>
      {searching ? null : (
        <div className="max-md:absolute max-md:right-0 max-md:bottom-0 max-md:left-[calc(var(--inset)+9.5rem)] max-md:h-61 min-[480px]:max-md:left-[calc(var(--inset)+10.25rem)] md:relative">
          <Snake className="absolute top-3.5 left-3.5 w-[16.25rem] max-w-none rotate-12 sm:-top-1 sm:w-[21.5rem] md:top-14 md:-left-2 md:w-[135%] md:rotate-0 lg:top-0 lg:left-0 lg:w-[112%]" />
        </div>
      )}
    </section>
  )
}

function Figures({ manifest }: { manifest: Manifest }) {
  const { kinds, checked, scan } = manifest
  const usable = USABLE_KINDS.reduce((sum, kind) => sum + kinds[kind], 0)
  const figures = [
    { id: "usable", value: usable, label: "ready to use" },
    {
      id: "checked",
      value: checked,
      label: (
        <>
          checked here by{" "}
          <a
            href={ANTT_URL}
            title="AnTT, the proof assistant of Rattle, on GitHub"
            className="underline decoration-on-field/60 underline-offset-3 hover:decoration-on-field hover:decoration-2"
          >
            AnTT
          </a>
        </>
      ),
    },
    {
      id: "scanned",
      value: scan.repositoriesSeen,
      label: "projects scanned",
    },
  ]
  return (
    <dl className="flex flex-col gap-y-3.5 pt-7 max-md:pl-[calc(var(--inset)-1.375rem)] md:flex-row md:gap-x-6 md:pt-8 lg:gap-x-9">
      {figures.map(({ id, value, label }) => (
        <div key={id} className="flex flex-col-reverse justify-end">
          <dt className="text-[14px] leading-snug font-medium lg:text-[14.5px]">
            {label}
          </dt>
          <dd className="text-[26px] leading-tight font-title">
            <CountUp value={value} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

interface WaysProps {
  onExample: (event: MouseEvent<HTMLAnchorElement>, text: string) => void
}

// The search box reads three kinds of question; each card asks one of them.
function Ways({ onExample }: WaysProps) {
  return (
    <section aria-labelledby="ways" className="pt-12">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-1 pb-4">
        <h2 id="ways" className="text-[24px] leading-tight font-title">
          Three ways to ask
        </h2>
        <p className="text-[14.5px] text-muted-foreground">
          One search box takes all three
        </p>
      </header>
      <ul className="grid gap-3 lg:grid-cols-3">
        {WAYS.map(({ mode, icon: Icon, title, example, gives }) => (
          <li key={mode}>
            <Link
              to="/"
              search={{ q: example }}
              onClick={(event) => onExample(event, example)}
              className="group flex h-full items-start gap-4 surface p-4.5 transition-colors hover:bg-raised"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-primary/20 text-brand-text ring-tile sm:size-12">
                <Icon
                  aria-hidden
                  className="size-5.5 transition-transform duration-200 group-hover:scale-115 motion-reduce:transition-none"
                />
              </span>
              <span className="flex min-w-0 flex-col items-start gap-2">
                <span className="text-[16.5px] leading-snug font-semibold tracking-[-0.012em]">
                  {title}
                </span>
                <code className="max-w-full rounded-[14px] bg-raised px-3 py-1 text-[13px] [overflow-wrap:anywhere] transition-colors group-hover:bg-raised-2">
                  <AnttCode text={example} />
                </code>
                <span className="text-[14.5px] text-soft-foreground">
                  {gives}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

import { USING_URL } from "@site/shared/config"
import { LemmaKind, Topic } from "@site/shared/lemma"
import type { Manifest } from "@site/shared/lemma"
import { CatalogSort, QueryMode, useCatalog } from "@site/shared/search"
import type { CatalogFilter } from "@site/shared/search"
import { Link } from "@tanstack/react-router"
import type { MouseEvent, ReactNode } from "react"

import { LemmaRow, TOPIC_COPY, TopicTile } from "@/entities/lemma"
import { MarksLegend, SEARCH_INPUT_ID, SearchPanel } from "@/features/search"
import type { SearchParts } from "@/features/search"
import { BeadLine } from "@/shared/ui/brand/bead-line"
import { Snake } from "@/shared/ui/brand/snake"
import { Panel } from "@/shared/ui/panel"
import { LINK_BUTTON } from "@/shared/ui/pill"

import { PICTURES } from "../config/pictures"
import type { LemmaPicture } from "../config/pictures"

const EXAMPLES = ["a && b = true -> b = true", "length take", "drop_take_swap"]
const USABLE_KINDS = [LemmaKind.TACTIC, LemmaKind.RATTLE, LemmaKind.LIBRARY]
const MOST_AUTHORS: CatalogFilter = { sort: CatalogSort.AUTHORS, page: 1 }
const TOP_ROWS = 6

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
          manifest={manifest}
          onExample={handleExample}
        />
      )}
      emptyState={<About manifest={manifest} />}
    />
  )
}

type HeroProps = {
  parts: SearchParts
  searching: boolean
  manifest: Manifest
  onExample: (event: MouseEvent<HTMLAnchorElement>, text: string) => void
}

// The box stays at one place in the tree while the field comes and goes, so it
// keeps focus.
function Hero({ parts, searching, manifest, onExample }: HeroProps) {
  const { box, modes } = parts
  return (
    <section
      aria-label="Search"
      className={
        searching
          ? "pb-2"
          : "relative overflow-hidden rounded-[1.75rem] bg-field text-on-field [--ring:var(--snake)] lg:grid lg:grid-cols-[minmax(0,1fr)_41%] lg:rounded-[2rem]"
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
            <p className="mt-4 max-w-[34rem] text-[16.5px] text-on-field/90 lg:text-[17.5px]">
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
        <div className={searching ? "pt-1" : "pt-1.5"}>{modes}</div>
        {searching ? null : (
          <>
            <p className="flex flex-wrap items-center gap-2 pt-1 text-[14px]">
              <span className="pr-1 text-on-field/85">Try</span>
              {EXAMPLES.map((example) => (
                <Link
                  key={example}
                  to="/"
                  search={{ q: example }}
                  onClick={(event) => onExample(event, example)}
                  className="rounded-full bg-on-field/12 px-3 py-1.5 font-mono text-[13px] hover:bg-on-field/22"
                >
                  {example}
                </Link>
              ))}
            </p>
            <Figures manifest={manifest} />
          </>
        )}
      </div>
      {searching ? null : (
        <div className="relative max-lg:h-68 sm:max-lg:h-80">
          <Snake className="absolute top-0 left-1/2 w-[min(88%,26rem)] -translate-x-1/2 lg:top-1/2 lg:left-0 lg:w-[93%] lg:translate-x-0 lg:-translate-y-1/2" />
        </div>
      )}
    </section>
  )
}

function Figures({ manifest }: { manifest: Manifest }) {
  const { kinds, checked, scan } = manifest
  const usable = USABLE_KINDS.reduce((sum, kind) => sum + kinds[kind], 0)
  const figures = [
    { value: usable, label: "to import or paste" },
    { value: checked, label: "with a proof checked here" },
    { value: scan.repositoriesSeen, label: "projects scanned" },
  ]
  return (
    <dl className="grid grid-cols-3 gap-x-4 pt-8 sm:flex sm:gap-x-9">
      {figures.map(({ value, label }) => (
        <div key={label} className="flex flex-col-reverse justify-end">
          <dt className="text-[13px] leading-snug text-on-field/90 sm:text-[14px]">
            {label}
          </dt>
          <dd className="text-[26px] leading-tight font-title">
            {value.toLocaleString("en")}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function About({ manifest }: { manifest: Manifest }) {
  const { scan, families } = manifest
  const { page } = useCatalog(MOST_AUTHORS)
  return (
    <div className="flex flex-col gap-14 pt-14">
      <section aria-labelledby="pictures">
        <SectionHead id="pictures" title="A lemma is a small fact, proved once">
          Four of them, drawn
        </SectionHead>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {PICTURES.map((picture) => (
            <li key={picture.slug}>
              <PictureCard picture={picture} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="topics">
        <SectionHead id="topics" title="Look by topic" />
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {Object.values(Topic).map((topic) => (
            <li key={topic}>
              <Link
                to="/browse/"
                search={{ topic }}
                className="flex h-full items-center gap-3.5 surface p-3 hover:bg-raised"
              >
                <TopicTile topic={topic} />
                <span className="min-w-0">
                  <span className="block leading-tight font-semibold">
                    {TOPIC_COPY[topic].label}
                  </span>
                  <span className="text-[13.5px] text-muted-foreground">
                    {page?.topics[topic]?.toLocaleString("en") ??
                      TOPIC_COPY[topic].about}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="most-authors"
        className="grid items-start gap-x-4 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]"
      >
        <div className="min-w-0">
          <SectionHead id="most-authors" title="Proved again and again">
            <Link to="/browse/" className="prose-link">
              Whole catalog
            </Link>
          </SectionHead>
          <ul className="flex flex-col gap-2.5">
            {page
              ? page.items
                  .filter(({ kind }) => kind !== LemmaKind.PRIVATE)
                  .slice(0, TOP_ROWS)
                  .map((item) => (
                    <li key={item.id}>
                      <LemmaRow lemma={item} />
                    </li>
                  ))
              : Array.from({ length: TOP_ROWS }, (_, index) => (
                  <li key={index} aria-hidden className="h-41 surface" />
                ))}
          </ul>
        </div>
        <aside className="flex flex-col gap-4 lg:pt-12.5">
          <Panel title="What the marks mean">
            <MarksLegend />
          </Panel>
          <Panel title="Where the lemmas come from">
            <p className="text-[14.5px] text-soft-foreground">
              From Rattle itself, from this library, and from public projects.
              We found {families} facts that people had proved by hand at least
              twice. Last scan: {scan.through.slice(0, 10)}.
            </p>
            <a href={USING_URL} className={`${LINK_BUTTON} mt-4`}>
              Set up your project
            </a>
          </Panel>
        </aside>
      </section>
    </div>
  )
}

type SectionHeadProps = {
  id: string
  title: string
  children?: ReactNode
}

function SectionHead({ id, title, children }: SectionHeadProps) {
  return (
    <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-1 pb-4">
      <h2 id={id} className="text-[24px] leading-tight font-title">
        {title}
      </h2>
      {children ? (
        <p className="text-[14.5px] text-muted-foreground">{children}</p>
      ) : null}
    </header>
  )
}

function PictureCard({ picture }: { picture: LemmaPicture }) {
  const { slug, name, title, about, relation, before, after } = picture
  return (
    <Link
      to="/lemma/$slug/"
      params={{ slug }}
      className="flex h-full flex-col surface p-2.5 hover:bg-raised"
    >
      <span
        aria-hidden
        className="flex h-39 flex-col justify-center gap-1.5 rounded-[0.875rem] bg-field px-5 text-on-field"
      >
        <BeadLine items={before} />
        <span className="text-center font-mono text-[17px] leading-6 font-semibold">
          {relation}
        </span>
        <BeadLine items={after} />
      </span>
      <span className="flex flex-1 flex-col px-2.5 pt-4 pb-2">
        <span className="text-[16.5px] leading-snug font-semibold tracking-[-0.012em]">
          {title}
        </span>
        <span className="mt-1.5 mb-3 text-[14.5px] text-soft-foreground">
          {about}
        </span>
        <code className="mt-auto text-[13px] text-muted-foreground">
          {name}
        </code>
      </span>
    </Link>
  )
}

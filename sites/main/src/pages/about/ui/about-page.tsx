import {
  RATTLE_INDEX_URL,
  UPSTREAM_REPOSITORY_URL,
  USING_URL,
} from "@site/shared/config"
import { lemmaSlug } from "@site/shared/lemma"
import type { Manifest } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import {
  BoxesIcon,
  CircleHelpIcon,
  DatabaseIcon,
  LightbulbIcon,
  SearchIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import type { LemmaPicture } from "@/entities/lemma"
import { MarksLegend } from "@/features/search"
import { BeadLine } from "@/shared/ui/brand/bead-line"
import { PageHeading } from "@/shared/ui/page-heading"
import { SnakeHead } from "@/shared/ui/logo-mark"
import { PageTile } from "@/shared/ui/page-tile"
import { Panel } from "@/shared/ui/panel"
import { LINK_BUTTON } from "@/shared/ui/pill"

// `authors` is how many people proved it again.
export interface ProvedPicture extends LemmaPicture {
  authors: number
}

interface AboutPageProps {
  manifest: Manifest
  pictures: ProvedPicture[]
}

export function AboutPage({ manifest, pictures }: AboutPageProps) {
  const { kinds, repeated, scan } = manifest
  const lemmas = Object.values(kinds).reduce((sum, count) => sum + count, 0)
  return (
    <>
      <PageHeading title="About" tile={<PageTile icon={SnakeHead} />}>
        One question, answered fast: has someone proved this already?
      </PageHeading>
      <div className="flex flex-col gap-12">
        <div className="grid items-stretch gap-3 lg:grid-cols-3">
          <Panel title="Rattle and AnTT" icon={BoxesIcon}>
            <Prose>
              Rattle is a language close to Rust. Its functions carry contracts,
              and the compiler asks you to prove them. The proofs are written in
              AnTT.
            </Prose>
            <a href={UPSTREAM_REPOSITORY_URL} className="mt-3 block prose-link">
              Rattle on GitHub
            </a>
          </Panel>
          <Panel title="A lemma" icon={LightbulbIcon}>
            <Prose>
              A lemma is a small proved fact that a bigger proof leans on. The
              same ones get proved by hand again and again, in project after
              project.
            </Prose>
          </Panel>
          <Panel title="This site" icon={SearchIcon}>
            <Prose>
              We keep over {roughly(lemmas)} lemmas in one place. Paste the goal
              you are stuck on and get a lemma to import or a proof to paste.
            </Prose>
            <Link to="/" search={{}} className="mt-3 block prose-link">
              Search the lemmas
            </Link>
            <p className="mt-4 text-[14.5px] text-muted-foreground">
              The idea came from{" "}
              <a href={RATTLE_INDEX_URL} className="prose-link">
                Rattle Index
              </a>
              : it lists the projects, and we wanted the same for lemmas.
            </p>
          </Panel>
        </div>

        <Pictures pictures={pictures} />

        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <Panel id="marks" title="What the marks mean" icon={CircleHelpIcon}>
            <MarksLegend wide />
          </Panel>
          <Panel title="Where the lemmas come from" icon={DatabaseIcon}>
            <Prose>
              From Rattle itself, from this library, and from{" "}
              <Link to="/projects/" className="prose-link">
                public projects
              </Link>
              . We found {repeated.facts} facts that two or more people had
              proved by hand. Last scan: {scan.through.slice(0, 10)}.
            </Prose>
            <a href={USING_URL} className={`${LINK_BUTTON} mt-4`}>
              Set up your project
            </a>
          </Panel>
        </div>
      </div>
    </>
  )
}

// The index keeps some statements twice, so the exact number belongs to the
// catalog, which counts them once.
function roughly(count: number) {
  return (Math.floor(count / 1000) * 1000).toLocaleString("en")
}

function Prose({ children }: { children: ReactNode }) {
  return <p className="text-[15.5px] text-soft-foreground">{children}</p>
}

// What the site is for, shown on the lemmas people write by hand most often.
function Pictures({ pictures }: Pick<AboutPageProps, "pictures">) {
  return (
    <section aria-labelledby="pictures">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-1 pb-4">
        <h2 id="pictures" className="text-[24px] leading-tight font-title">
          Proved again and again
        </h2>
        <p className="text-[14.5px] text-muted-foreground">
          <Link to="/top/" className="prose-link">
            All top lemmas
          </Link>
        </p>
      </header>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {pictures.map((picture) => (
          <li key={picture.id}>
            <PictureCard picture={picture} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function PictureCard({ picture }: { picture: ProvedPicture }) {
  const { id, name, title, about, authors } = picture
  const { relation, before, after } = picture
  return (
    <Link
      to="/lemma/$slug/"
      params={{ slug: lemmaSlug(id) }}
      className="flex h-full flex-col surface px-5 pt-6 pb-4 transition-colors hover:bg-raised"
    >
      <span aria-hidden className="flex flex-col gap-1.5 text-muted-foreground">
        <BeadLine items={before} />
        <span className="text-center font-mono text-[17px] leading-6 font-semibold">
          {relation}
        </span>
        <BeadLine items={after} />
      </span>
      <span className="flex flex-1 flex-col pt-5">
        <span className="text-[16.5px] leading-snug font-semibold tracking-[-0.012em]">
          {title}
        </span>
        <span className="mt-1.5 mb-3 text-[14.5px] text-soft-foreground">
          {about}
        </span>
        <span className="mt-auto flex items-baseline justify-between gap-3 text-[13px] text-muted-foreground">
          <code>{name}</code>
          <span className="text-[13.5px] whitespace-nowrap">
            <span className="font-semibold text-foreground">{authors}</span>{" "}
            re-proved it
          </span>
        </span>
      </span>
    </Link>
  )
}

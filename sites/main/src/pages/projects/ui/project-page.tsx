import { sourceUrl } from "@site/shared/lemma"
import type { LemmaSource, Project } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import { ExternalLinkIcon } from "lucide-react"

import { LemmaRow, SourceLink } from "@/entities/lemma"
import { SECTIONS } from "@/shared/config/sections"
import { PageHeading } from "@/shared/ui/page-heading"
import { PageTile } from "@/shared/ui/page-tile"
import { LINK_BUTTON } from "@/shared/ui/pill"

import { lemmaCount, licenceText } from "../lib/project-text"

interface ProjectPageProps {
  project: Project
  // GitHub does not show it any more.
  gone: boolean
}

export function ProjectPage({ project, gone }: ProjectPageProps) {
  const { repo, licences, lemmas, rattleIndex } = project
  return (
    <>
      <PageHeading
        title={repo}
        tile={<PageTile icon={SECTIONS.PROJECTS.icon} />}
        crumbs={<Link to="/projects/">Projects</Link>}
      >
        <p>
          {lemmaCount(lemmas.length)} with a proof there. Licence:{" "}
          {licenceText(licences)}.
        </p>
        {gone ? (
          <p className="pt-2">
            The repository is no longer public. This is where the proofs were.
          </p>
        ) : (
          <a
            href={`https://github.com/${repo}`}
            className={`${LINK_BUTTON} mt-4`}
          >
            <ExternalLinkIcon aria-hidden className="size-4" />
            Open on GitHub
          </a>
        )}
        {rattleIndex ? (
          <p className="pt-3 text-[14.5px] text-muted-foreground">
            <a href={rattleIndex.page} className="prose-link">
              On Rattle Index
            </a>{" "}
            under {rattleIndex.category}
          </p>
        ) : null}
      </PageHeading>
      <ul className="flex flex-col gap-2.5">
        {lemmas.map(({ places, ...lemma }) => (
          <li key={lemma.id}>
            <LemmaRow lemma={lemma}>
              <Places places={places} gone={gone} />
            </LemmaRow>
          </li>
        ))}
      </ul>
    </>
  )
}

interface PlacesProps {
  places: LemmaSource[]
  gone: boolean
}

function Places({ places, gone }: PlacesProps) {
  return (
    <ul className="pt-1 font-mono text-[13.5px]">
      {places.map((place) => (
        <li key={sourceUrl(place)}>
          <SourceLink source={place} gone={gone} />
        </li>
      ))}
    </ul>
  )
}

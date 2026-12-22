import { sourceUrl } from "@site/shared/lemma"
import type { LemmaSource, Project } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import { ExternalLinkIcon } from "lucide-react"

import { LemmaRow } from "@/entities/lemma"
import { SECTIONS } from "@/shared/config/sections"
import { PageHeading } from "@/shared/ui/page-heading"
import { LINK_BUTTON } from "@/shared/ui/pill"
import { SectionTile } from "@/shared/ui/section-tile"

import { lemmaCount, licenceText } from "../lib/project-text"

type ProjectPageProps = {
  project: Project
}

export function ProjectPage({ project }: ProjectPageProps) {
  const { repo, licences, lemmas } = project
  return (
    <>
      <PageHeading
        title={repo}
        tile={<SectionTile icon={SECTIONS.PROJECTS.icon} />}
        crumbs={<Link to="/projects/">Projects</Link>}
      >
        <p>
          {lemmaCount(lemmas.length)} with a proof there. Licence:{" "}
          {licenceText(licences)}.
        </p>
        <a
          href={`https://github.com/${repo}`}
          className={`${LINK_BUTTON} mt-4`}
        >
          <ExternalLinkIcon aria-hidden className="size-4" />
          Open on GitHub
        </a>
      </PageHeading>
      <ul className="flex flex-col gap-2.5">
        {lemmas.map(({ places, ...lemma }) => (
          <li key={lemma.id}>
            <LemmaRow lemma={lemma}>
              <Places places={places} />
            </LemmaRow>
          </li>
        ))}
      </ul>
    </>
  )
}

function Places({ places }: { places: LemmaSource[] }) {
  return (
    <ul className="pt-1 font-mono text-[13.5px]">
      {places.map((place) => (
        <li key={sourceUrl(place)}>
          <a className="prose-link" href={sourceUrl(place)}>
            {place.path}:{place.line}
          </a>
        </li>
      ))}
    </ul>
  )
}

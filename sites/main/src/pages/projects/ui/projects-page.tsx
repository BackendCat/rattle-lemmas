import { TEST_ID } from "@site/shared/config"
import type { ProjectSummary } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import { useState } from "react"

import { SECTIONS } from "@/shared/config/sections"
import { FilterField } from "@/shared/ui/filter-field"
import { PageHeading } from "@/shared/ui/page-heading"
import { SectionTile } from "@/shared/ui/section-tile"

import { lemmaCount, licenceText } from "../lib/project-text"

type ProjectsPageProps = {
  projects: ProjectSummary[]
}

export function ProjectsPage({ projects }: ProjectsPageProps) {
  const [text, setText] = useState("")
  const needle = text.trim().toLowerCase()
  const shown = projects.filter(({ repo }) =>
    repo.toLowerCase().includes(needle)
  )

  return (
    <>
      <PageHeading
        title="Projects"
        tile={<SectionTile icon={SECTIONS.PROJECTS.icon} />}
      >
        The public repositories where we found lemmas that several people had
        proved. Thank you for publishing them.
      </PageHeading>
      <div className="flex pb-3.5">
        <FilterField
          label="Filter by owner or repository"
          value={text}
          onChange={setText}
        />
      </div>
      <p aria-live="polite" className="px-1 pb-3 text-soft-foreground">
        <strong className="text-[24px] font-title text-foreground">
          {shown.length}
        </strong>{" "}
        {shown.length === 1 ? "repository" : "repositories"}
      </p>
      {shown.length ? (
        <ul className="surface p-2 sm:p-3">
          {shown.map(({ repo, licences, count }) => (
            <li key={repo} data-testid={TEST_ID.PROJECT_ROW}>
              <ProjectLink repo={repo} licences={licences} count={count} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="surface p-6 text-soft-foreground">
          No repository has this in its name.
        </p>
      )}
    </>
  )
}

function ProjectLink({ repo, licences, count }: ProjectSummary) {
  const [owner, name] = repo.split("/")
  return (
    <Link
      to="/projects/$owner/$name/"
      params={{ owner, name }}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 rounded-xl px-3 py-2.5 hover:bg-raised sm:grid-cols-[minmax(0,1fr)_12rem_6rem]"
    >
      <span className="font-medium">
        <span className="font-normal text-muted-foreground">{owner}/</span>
        {name}
      </span>
      <span className="text-[14px] text-muted-foreground max-sm:row-start-2">
        {licenceText(licences)}
      </span>
      <span className="text-right text-[14px] text-soft-foreground">
        {lemmaCount(count)}
      </span>
    </Link>
  )
}

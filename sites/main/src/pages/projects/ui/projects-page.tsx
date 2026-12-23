import { RATTLE_INDEX_URL } from "@site/shared/config"
import type { ProjectList } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import { RotateCcwIcon, UsersIcon } from "lucide-react"

import { SECTIONS } from "@/shared/config/sections"
import { formatDay } from "@/shared/lib/format-day"
import { cn } from "@/shared/lib/utils"
import { PageHeading } from "@/shared/ui/page-heading"
import { PageTile } from "@/shared/ui/page-tile"
import { ICON_BUTTON, LINK_BUTTON } from "@/shared/ui/pill"

import {
  filtersOf,
  isGrouped,
  toggleGrouping,
  withoutFilters,
} from "../lib/projects-search"
import type { ProjectsSearch } from "../lib/projects-search"
import { ownerOf, useProjectsTable } from "../lib/projects-table"
import { NarrowControls } from "./narrow-controls"
import { ProjectsTable } from "./projects-table"

interface ProjectsPageProps {
  list: ProjectList
  search: ProjectsSearch
  onSearch: (search: ProjectsSearch) => void
}

export function ProjectsPage({ list, search, onSearch }: ProjectsPageProps) {
  const table = useProjectsTable(list, search)
  const shown = table.getFilteredRowModel().rows
  const authors = new Set(shown.map(({ original }) => ownerOf(original))).size
  const grouped = isGrouped(search)

  return (
    <>
      <PageHeading
        title="Projects"
        tile={<PageTile icon={SECTIONS.PROJECTS.icon} />}
      >
        The public repositories where we found lemmas that several people had
        proved. Thank you for publishing them.
      </PageHeading>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1 pb-3">
        <p aria-live="polite" className="text-soft-foreground">
          <strong className="text-[24px] font-title text-foreground">
            {shown.length}
          </strong>{" "}
          {shown.length === 1 ? "repository" : "repositories"} by {authors}{" "}
          {authors === 1 ? "author" : "authors"}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={grouped}
            onClick={() => onSearch(toggleGrouping(search))}
            className={cn(
              LINK_BUTTON,
              "bg-card hover:bg-raised",
              grouped && "bg-primary/22 hover:bg-primary/30"
            )}
          >
            <UsersIcon aria-hidden className="size-4" />
            Group by author
          </button>
          {filtersOf(search).length ? (
            <Link
              to="/projects/"
              search={withoutFilters(search)}
              resetScroll={false}
              title="Reset filters"
              aria-label="Reset filters"
              className={ICON_BUTTON}
            >
              <RotateCcwIcon
                aria-hidden
                className="size-4.5 transition-transform duration-500 group-hover:-rotate-360 motion-reduce:transition-none"
              />
            </Link>
          ) : null}
        </div>
      </div>
      <NarrowControls
        projects={list.projects}
        search={search}
        onChange={onSearch}
      />
      <ProjectsTable
        list={list}
        rows={table.getRowModel().rows}
        search={search}
        onChange={onSearch}
      />
      {shown.length ? null : (
        <div className="flex flex-col items-start gap-4 p-6">
          <p className="text-soft-foreground">
            No repository fits all of these filters.
          </p>
          <Link
            to="/projects/"
            search={withoutFilters(search)}
            resetScroll={false}
            className={cn(LINK_BUTTON, "bg-card")}
          >
            Clear filters
          </Link>
        </div>
      )}
      <p className="px-1 pt-5 text-[14.5px] text-muted-foreground">
        Descriptions, stars and last pushes are from GitHub as of{" "}
        <time dateTime={list.githubReadOn}>{formatDay(list.githubReadOn)}</time>
        . An author's count has each lemma once, however many of the
        repositories prove it.
      </p>
      <p className="px-1 pt-1.5 text-[14.5px] text-muted-foreground">
        Categories from{" "}
        <a href={RATTLE_INDEX_URL} className="prose-link">
          Rattle Index
        </a>
        , CC0, as of{" "}
        <time dateTime={list.categoriesMadeOn}>
          {formatDay(list.categoriesMadeOn)}
        </time>
        .
      </p>
    </>
  )
}

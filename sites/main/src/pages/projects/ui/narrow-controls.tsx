import type { ProjectSummary } from "@site/shared/lemma"
import { ArrowDownIcon, ArrowUpIcon, ListFilterIcon } from "lucide-react"
import { useState } from "react"

import { cn } from "@/shared/lib/utils"
import { Choice } from "@/shared/ui/choice"
import { LINK_BUTTON } from "@/shared/ui/pill"

import { COLUMN_COPY, PROJECT_COLUMNS, ProjectColumn } from "../config/columns"
import {
  filtersOf,
  nextSort,
  readSort,
  writeSort,
} from "../lib/projects-search"
import type { ProjectsSearch } from "../lib/projects-search"
import { ColumnFilter } from "./column-filter"

const SORT_OPTIONS = PROJECT_COLUMNS.map((column) => ({
  value: column,
  label: COLUMN_COPY[column].label,
}))
const FOLDED = PROJECT_COLUMNS.filter(
  (column) => column !== ProjectColumn.REPOSITORY
)

interface NarrowControlsProps {
  projects: ProjectSummary[]
  search: ProjectsSearch
  onChange: (search: ProjectsSearch) => void
}

// Does the work of the table's header where its columns do not fit.
export function NarrowControls({
  projects,
  search,
  onChange,
}: NarrowControlsProps) {
  const [open, setOpen] = useState(false)
  const sort = readSort(search)
  const active = filtersOf(search).filter(
    ({ id }) => id !== ProjectColumn.REPOSITORY
  ).length
  const DirectionIcon = sort.desc ? ArrowDownIcon : ArrowUpIcon

  function handleSort(name: string) {
    const column = PROJECT_COLUMNS.find((known) => known === name)
    if (column && column !== sort.column)
      onChange({ ...search, sort: writeSort(nextSort(sort, column)) })
  }

  function handleTurn() {
    onChange({ ...search, sort: writeSort(nextSort(sort, sort.column)) })
  }

  return (
    <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-2 bg-background px-4 py-2.5 [--raised-2:var(--active)] [--raised:var(--card)] lg:hidden">
      <ColumnFilter
        column={ProjectColumn.REPOSITORY}
        projects={projects}
        search={search}
        onChange={onChange}
      />
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2">
        <Choice
          label="Sort by"
          value={sort.column}
          options={SORT_OPTIONS}
          onChange={handleSort}
        />
        <button
          type="button"
          onClick={handleTurn}
          aria-label={
            sort.desc ? "Sorted from the top" : "Sorted from the bottom"
          }
          title="Reverse the order"
          className={cn(LINK_BUTTON, "size-9.5 px-0")}
        >
          <DirectionIcon aria-hidden className="size-4" />
        </button>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((wasOpen) => !wasOpen)}
          className={cn(LINK_BUTTON, "h-9.5", active && "bg-primary/22")}
        >
          <ListFilterIcon aria-hidden className="size-4" />
          Filters
          {active ? <span>{active}</span> : null}
        </button>
      </div>
      {open ? (
        <div className="grid grid-cols-2 gap-x-2 gap-y-2.5 pt-1">
          {FOLDED.map((column) => (
            <div key={column}>
              <p
                aria-hidden
                className="px-3.5 pb-1 text-[13px] text-muted-foreground"
              >
                {COLUMN_COPY[column].label}
              </p>
              <ColumnFilter
                column={column}
                projects={projects}
                search={search}
                onChange={onChange}
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

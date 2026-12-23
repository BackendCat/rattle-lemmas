import type { ProjectList } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from "lucide-react"
import { Fragment } from "react"

import { cn } from "@/shared/lib/utils"

import { COLUMN_COPY, PROJECT_COLUMNS, ProjectColumn } from "../config/columns"
import {
  nextSort,
  openOwners,
  readSort,
  toggleOwner,
  writeSort,
} from "../lib/projects-search"
import type { ProjectSort, ProjectsSearch } from "../lib/projects-search"
import { ownerOf } from "../lib/projects-table"
import type { ProjectRow } from "../lib/projects-table"
import { AuthorRow, RepositoryRow, RowPlace } from "./project-rows"
import { ColumnFilter } from "./column-filter"

const WIDTH: Record<ProjectColumn, string> = {
  [ProjectColumn.REPOSITORY]: "",
  [ProjectColumn.LEMMAS]: "w-24",
  [ProjectColumn.IMPORTABLE]: "w-30",
  [ProjectColumn.LINK_ONLY]: "w-26",
  [ProjectColumn.LICENCE]: "w-42",
  [ProjectColumn.STARS]: "w-24",
  [ProjectColumn.PUSHED]: "w-38",
}

interface ProjectsTableProps {
  list: ProjectList
  rows: ProjectRow[]
  search: ProjectsSearch
  onChange: (search: ProjectsSearch) => void
}

// Below the width of its columns the table is a list of cards, and roles say
// what the changed display would hide from a screen reader.
export function ProjectsTable({
  list,
  rows,
  search,
  onChange,
}: ProjectsTableProps) {
  const open = openOwners(search)
  const owned = Map.groupBy(list.projects, ownerOf)
  const hasGroups = rows.some(({ subRows }) => subRows.length > 1)

  return (
    <table
      role="table"
      aria-label="Projects"
      className={cn(
        "w-full border-separate border-spacing-0 surface max-lg:block lg:table-fixed",
        !rows.length && "max-lg:hidden"
      )}
    >
      <thead
        role="rowgroup"
        className="sticky top-0 z-10 bg-background max-lg:hidden"
      >
        <tr role="row">
          {PROJECT_COLUMNS.map((column) => (
            <ColumnHeader
              key={column}
              column={column}
              sort={readSort(search)}
              search={search}
            />
          ))}
        </tr>
        <tr role="row">
          {PROJECT_COLUMNS.map((column) => (
            <td
              key={column}
              role="cell"
              className="border-b bg-card px-1 pb-3 first:pl-4 last:pr-4"
            >
              <ColumnFilter
                column={column}
                projects={list.projects}
                search={search}
                onChange={onChange}
              />
            </td>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="below-sticky max-lg:block max-lg:p-1.5">
        {rows.map((row) => {
          if (!row.subRows.length)
            return (
              <RepositoryRow key={row.id} row={row} place={RowPlace.FLAT} />
            )
          if (row.subRows.length === 1)
            return (
              <RepositoryRow
                key={row.id}
                row={row.subRows[0]}
                place={hasGroups ? RowPlace.ALONE : RowPlace.FLAT}
              />
            )
          const owner = ownerOf(row.original)
          const isOpen = open.has(owner)
          return (
            <Fragment key={row.id}>
              <AuthorRow
                row={row}
                total={owned.get(owner)?.length ?? 0}
                open={isOpen}
                onToggle={() => onChange(toggleOwner(search, owner))}
              />
              {row.subRows.map((member) => (
                <RepositoryRow
                  key={member.id}
                  row={member}
                  place={isOpen ? RowPlace.MEMBER : RowPlace.FOLDED}
                />
              ))}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}

interface ColumnHeaderProps {
  column: ProjectColumn
  sort: ProjectSort
  search: ProjectsSearch
}

function ColumnHeader({ column, sort, search }: ColumnHeaderProps) {
  const { label, meaning, isFigure } = COLUMN_COPY[column]
  const isSorted = sort.column === column
  const SortedIcon = sort.desc ? ArrowDownIcon : ArrowUpIcon
  const Icon = isSorted ? SortedIcon : ChevronsUpDownIcon
  const direction = sort.desc ? "descending" : "ascending"
  return (
    <th
      role="columnheader"
      scope="col"
      aria-sort={isSorted ? direction : undefined}
      className={cn(
        "bg-card px-1 pt-3 pb-1.5 text-left text-[13.5px] font-medium first:rounded-tl-[1.25rem] first:pl-4 last:rounded-tr-[1.25rem] last:pr-4",
        WIDTH[column]
      )}
    >
      <Link
        to="/projects/"
        search={{ ...search, sort: writeSort(nextSort(sort, column)) }}
        resetScroll={false}
        title={meaning}
        className={cn(
          "group flex items-center gap-1 rounded-lg px-3 py-1 whitespace-nowrap text-muted-foreground hover:text-foreground",
          isFigure && "flex-row-reverse",
          isSorted && "font-semibold text-foreground"
        )}
      >
        {label}
        <Icon
          aria-hidden
          className={cn(
            "size-3.5 shrink-0",
            isSorted
              ? "text-brand-text"
              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          )}
        />
      </Link>
    </th>
  )
}

import { TEST_ID } from "@site/shared/config"
import { Link } from "@tanstack/react-router"
import { ChevronRightIcon, StarIcon } from "lucide-react"
import type { ReactNode } from "react"

import { formatDay } from "@/shared/lib/format-day"
import { cn } from "@/shared/lib/utils"

import { ProjectColumn } from "../config/columns"
import { isGone, ownerOf } from "../lib/projects-table"
import type { ProjectRow } from "../lib/projects-table"

export const RowPlace = {
  // In a table without groups.
  FLAT: "FLAT",
  // The only repository of its author, among the groups.
  ALONE: "ALONE",
  // In an open group and in a closed one.
  MEMBER: "MEMBER",
  FOLDED: "FOLDED",
} as const
export type RowPlace = (typeof RowPlace)[keyof typeof RowPlace]

const ROW =
  "group/row relative hover:bg-raised max-lg:flex max-lg:flex-wrap max-lg:items-baseline max-lg:gap-x-3.5 max-lg:gap-y-1 max-lg:rounded-2xl max-lg:p-3 max-lg:pl-9"
const CELL =
  "align-baseline text-soft-foreground max-lg:text-[14px] lg:px-4 lg:py-2.5 lg:text-[14.5px] lg:group-hover/row:bg-raised lg:last:pr-7"
const NAME_CELL = `${CELL} max-lg:w-full lg:pl-11`
// The name is the link, and it covers the whole row.
const ROW_LINK =
  "text-left font-medium text-foreground transition-colors after:absolute after:inset-0 lit:text-brand-text"

interface RepositoryRowProps {
  row: ProjectRow
  place: RowPlace
}

export function RepositoryRow({ row, place }: RepositoryRowProps) {
  const { repo, github } = row.original
  const [owner, name] = repo.split("/")
  const isMember = place === RowPlace.MEMBER || place === RowPlace.FOLDED
  return (
    <tr
      role="row"
      data-testid={place === RowPlace.FOLDED ? undefined : TEST_ID.PROJECT_ROW}
      className={cn(
        ROW,
        place === RowPlace.FLAT && "max-lg:pl-3",
        isMember && "max-lg:pl-14",
        place === RowPlace.FOLDED && "folded-row"
      )}
    >
      <td
        role="cell"
        className={cn(
          NAME_CELL,
          place === RowPlace.FLAT && "lg:pl-7",
          isMember && "lg:pl-17"
        )}
      >
        <Link
          data-row-link
          to="/projects/$owner/$name/"
          params={{ owner, name }}
          className={ROW_LINK}
        >
          <span
            className={
              isMember
                ? "sr-only"
                : "font-normal text-muted-foreground transition-colors lit:text-brand-text"
            }
          >
            {owner}/
          </span>
          {name}
        </Link>
        {github?.description ? (
          <p
            title={github.description}
            className="line-clamp-2 text-[13.5px] text-muted-foreground lg:line-clamp-1"
          >
            {github.description}
          </p>
        ) : null}
        {github === null ? (
          <p className="text-[13.5px] text-warn">No longer public</p>
        ) : null}
      </td>
      <Figures row={row} />
    </tr>
  )
}

interface AuthorRowProps {
  // A group with the repositories that pass the filters.
  row: ProjectRow
  // All repositories of the author.
  total: number
  open: boolean
  onToggle: () => void
}

export function AuthorRow({ row, total, open, onToggle }: AuthorRowProps) {
  const shown = row.subRows.length
  return (
    <tr role="row" data-testid={TEST_ID.AUTHOR_ROW} className={ROW}>
      <td role="cell" className={NAME_CELL}>
        <button
          type="button"
          data-row-link
          aria-expanded={open}
          onClick={onToggle}
          className={cn(ROW_LINK, "cursor-pointer")}
        >
          <ChevronRightIcon
            aria-hidden
            className={cn(
              "absolute left-3 mt-1 size-4 text-muted-foreground transition lg:left-5 lit:text-brand-text",
              open && "rotate-90"
            )}
          />
          {ownerOf(row.original)}
          <span className="pl-2.5 text-[13.5px] font-normal text-muted-foreground">
            {shown === total ? total : `${shown} of ${total}`} repositories
          </span>
        </button>
      </td>
      <Figures row={row} />
    </tr>
  )
}

// The same figures for a repository and, taken together, for an author.
function Figures({ row }: { row: ProjectRow }) {
  const category = row.getValue<string | undefined>(ProjectColumn.CATEGORY)
  const licence = row.getValue<string | undefined>(ProjectColumn.LICENCE)
  const stars = row.getValue<number | undefined>(ProjectColumn.STARS)
  const gone = isGone(row)
  const pushedAt = row.getValue<string | undefined>(ProjectColumn.PUSHED)
  return (
    <>
      <td role="cell" className={cn(CELL, !category && "max-lg:hidden")}>
        {category}
      </td>
      <Figure
        value={row.getValue(ProjectColumn.LEMMAS)}
        unit={row.getValue(ProjectColumn.LEMMAS) === 1 ? "lemma" : "lemmas"}
      />
      <Figure value={row.getValue(ProjectColumn.READY)} unit="ready" />
      <td role="cell" className={CELL}>
        {licence ? (
          <span className="lg:whitespace-pre-line">
            {licence.replaceAll(", ", ",\n")}
          </span>
        ) : (
          <Absent>none found</Absent>
        )}
      </td>
      <Figure
        value={stars}
        absent={gone ? null : "unknown"}
        icon={<StarIcon className="mr-1 inline size-3.5 align-[-0.1em]" />}
        unit={stars === 1 ? "star" : "stars"}
      />
      <td
        role="cell"
        className={cn(
          CELL,
          "whitespace-nowrap lg:text-right",
          !pushedAt && "max-lg:hidden"
        )}
      >
        {pushedAt ? (
          <>
            <span className="text-muted-foreground lg:hidden">pushed </span>
            <time dateTime={pushedAt}>{formatDay(pushedAt)}</time>
          </>
        ) : (
          <Absent>{gone ? null : "unknown"}</Absent>
        )}
      </td>
    </>
  )
}

interface FigureProps {
  value: number | undefined
  unit: string
  // Stands in the place of a missing value.
  absent?: string | null
  // Stands for the unit on a card.
  icon?: ReactNode
}

// On a card a figure names its unit, and a zero is not worth a place.
function Figure({ value, unit, absent = null, icon }: FigureProps) {
  return (
    <td
      role="cell"
      className={cn(CELL, "lg:text-right", !value && "max-lg:hidden")}
    >
      {value ? (
        <>
          {icon ? (
            <span aria-hidden className="lg:hidden">
              {icon}
            </span>
          ) : null}
          {value.toLocaleString("en")}
          <span className={cn("lg:hidden", icon && "sr-only")}> {unit}</span>
        </>
      ) : (
        <Absent>{value ?? absent}</Absent>
      )}
    </td>
  )
}

function Absent({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground opacity-70">{children}</span>
}

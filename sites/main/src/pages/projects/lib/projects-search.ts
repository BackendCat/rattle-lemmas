import {
  AT_LEAST,
  COLUMN_COPY,
  PROJECT_COLUMNS,
  PUSHED_WITHIN_DAYS,
  ProjectColumn,
} from "../config/columns"

const DESCENDING = "-"
const UNGROUPED = "off"

export interface ProjectSort {
  column: ProjectColumn
  desc: boolean
}

// The view of the table as its address has it: a filter under the name of its
// column, "-stars" for the most stars first, owners of the open groups with
// commas between them.
export interface ProjectsSearch extends Partial<Record<ProjectColumn, string>> {
  sort?: string | undefined
  group?: typeof UNGROUPED | undefined
  open?: string | undefined
}

const DEFAULT_SORT: ProjectSort = { column: ProjectColumn.LEMMAS, desc: true }

// Reads the view out of an address, dropping anything unknown.
export function readProjectsSearch(
  search: Record<string, unknown>
): ProjectsSearch {
  const filters = PROJECT_COLUMNS.flatMap((column) => {
    const value = search[column]
    return typeof value === "string" && isFilter(column, value)
      ? [[column, value]]
      : []
  })
  const { sort, group, open } = search
  return {
    ...(Object.fromEntries(filters) as ProjectsSearch),
    ...(typeof sort === "string" &&
      parseSort(sort) && { sort: writeSort(readSort({ sort })) }),
    ...(group === UNGROUPED && { group }),
    ...(typeof open === "string" && open && { open }),
  }
}

function isFilter(column: ProjectColumn, value: string) {
  const steps =
    column === ProjectColumn.PUSHED ? PUSHED_WITHIN_DAYS : AT_LEAST[column]
  return steps ? steps.includes(Number(value)) : value !== ""
}

export function readSort({ sort }: Pick<ProjectsSearch, "sort">): ProjectSort {
  return (sort && parseSort(sort)) || DEFAULT_SORT
}

function parseSort(sort: string): ProjectSort | undefined {
  const desc = sort.startsWith(DESCENDING)
  const name = desc ? sort.slice(DESCENDING.length) : sort
  const column = PROJECT_COLUMNS.find((known) => known === name)
  return column && { column, desc }
}

// The usual order needs no word in the address.
export function writeSort({ column, desc }: ProjectSort) {
  if (column === DEFAULT_SORT.column && desc === DEFAULT_SORT.desc)
    return undefined
  return `${desc ? DESCENDING : ""}${column}`
}

// The order a click on a column gives: its natural one, then the reverse.
export function nextSort(current: ProjectSort, column: ProjectColumn) {
  const desc =
    current.column === column ? !current.desc : COLUMN_COPY[column].isFigure
  return { column, desc }
}

export function filtersOf(search: ProjectsSearch) {
  return PROJECT_COLUMNS.flatMap((column) => {
    const value = search[column]
    return value ? [{ id: column, value }] : []
  })
}

export function withoutFilters({
  sort,
  group,
  open,
}: ProjectsSearch): ProjectsSearch {
  return { sort, group, open }
}

export function isGrouped({ group }: ProjectsSearch) {
  return group !== UNGROUPED
}

export function toggleGrouping(search: ProjectsSearch): ProjectsSearch {
  return { ...search, group: isGrouped(search) ? UNGROUPED : undefined }
}

export function openOwners({ open }: ProjectsSearch) {
  return new Set(open?.split(","))
}

export function toggleOwner(
  search: ProjectsSearch,
  owner: string
): ProjectsSearch {
  const owners = openOwners(search)
  if (!owners.delete(owner)) owners.add(owner)
  return { ...search, open: [...owners].join(",") || undefined }
}

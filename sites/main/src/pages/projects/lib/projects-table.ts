import type { ProjectList, ProjectSummary } from "@site/shared/lemma"
import {
  columnFilteringFeature,
  columnGroupingFeature,
  constructAggregationFn,
  createColumnHelper,
  createFilteredRowModel,
  createGroupedRowModel,
  createSortedRowModel,
  rowAggregationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import type { Row } from "@tanstack/react-table"
import { useMemo } from "react"

import { NONE, ProjectColumn } from "../config/columns"
import { filtersOf, isGrouped, readSort } from "./projects-search"
import type { ProjectsSearch } from "./projects-search"

const OWNER = "owner"
const DAY_MS = 24 * 60 * 60 * 1000

interface Group {
  rows: ReadonlyArray<{ original: ProjectSummary }>
}

const features = tableFeatures({
  columnFilteringFeature,
  columnGroupingFeature,
  rowAggregationFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  groupedRowModel: createGroupedRowModel(),
  sortedRowModel: createSortedRowModel(),
  aggregationFns: {
    owner: constructAggregationFn({
      aggregate: ({ rows }: Group) => ownerOf(rows[0].original),
    }),
    total: constructAggregationFn({ aggregate: sumOfKnown }),
    // The measure is people: what an author proved in two repositories is one
    // lemma.
    distinctLemmas: constructAggregationFn({
      aggregate: ({ rows }: Group) => distinct(rows, "lemmas"),
    }),
    distinctReady: constructAggregationFn({
      aggregate: ({ rows }: Group) => distinct(rows, "ready"),
    }),
    categories: constructAggregationFn({
      aggregate: ({ rows }: Group) => {
        const all = categoriesOf(rows.map(({ original }) => original))
        return all.length > 1 ? `${all.length} categories` : all.at(0)
      },
    }),
    licences: constructAggregationFn({
      aggregate: ({ rows }: Group) => {
        const all = rows.flatMap(({ original }) => original.licences)
        return licenceText([...new Set(all)])
      },
    }),
    latest: constructAggregationFn({
      aggregate: ({ rows }: Group) =>
        rows
          .flatMap(({ original: { github } }) => github?.pushedAt ?? [])
          .sort()
          .at(-1),
    }),
  },
})
type Features = typeof features
export type ProjectRow = Row<Features, ProjectSummary>

const helper = createColumnHelper<Features, ProjectSummary>()

// A missing number is a repository GitHub does not have; it goes last and adds
// nothing to a sum.
const FIGURE = {
  sortFn: byNumber,
  sortUndefined: "last",
  filterFn: hasAtLeast,
} as const

// The projects as the address wants them. A group of an author has the distinct
// lemmas, all stars, the latest push and all licences of the rows that pass the
// filters.
export function useProjectsTable(
  { projects, githubReadOn }: ProjectList,
  search: ProjectsSearch
) {
  const columns = useMemo(() => columnsOf(githubReadOn), [githubReadOn])
  const state = useMemo(() => tableState(search), [search])
  return useTable({ features, columns, data: projects, state })
}

function columnsOf(githubReadOn: string) {
  return helper.columns([
    helper.accessor(ownerOf, { id: OWNER }),
    helper.accessor(({ repo }) => repo, {
      id: ProjectColumn.REPOSITORY,
      sortFn: byText,
      filterFn: ({ original }, _, text: string) => mentions(original, text),
      aggregationFn: "owner",
    }),
    helper.accessor("category", {
      id: ProjectColumn.CATEGORY,
      sortFn: byText,
      sortUndefined: "last",
      filterFn: ({ original }, _, category: string) =>
        (original.category ?? NONE) === category,
      aggregationFn: "categories",
    }),
    helper.accessor(({ lemmas }) => lemmas.length, {
      id: ProjectColumn.LEMMAS,
      ...FIGURE,
      aggregationFn: "distinctLemmas",
    }),
    helper.accessor(({ ready }) => ready.length, {
      id: ProjectColumn.READY,
      ...FIGURE,
      aggregationFn: "distinctReady",
    }),
    helper.accessor(({ licences }) => licenceText(licences), {
      id: ProjectColumn.LICENCE,
      sortFn: byText,
      sortUndefined: "last",
      filterFn: ({ original: { licences } }, _, licence: string) =>
        licence === NONE ? !licences.length : licences.includes(licence),
      aggregationFn: "licences",
    }),
    helper.accessor(({ github }) => github?.stars, {
      id: ProjectColumn.STARS,
      ...FIGURE,
      aggregationFn: "total",
    }),
    helper.accessor(({ github }) => github?.pushedAt, {
      id: ProjectColumn.PUSHED,
      sortFn: byText,
      sortUndefined: "last",
      filterFn: ({ original: { github } }, _, days: string) => {
        const since = Date.parse(githubReadOn) - Number(days) * DAY_MS
        return Boolean(github && Date.parse(github.pushedAt) >= since)
      },
      aggregationFn: "latest",
    }),
  ])
}

function tableState(search: ProjectsSearch) {
  const { column, desc } = readSort(search)
  return {
    columnFilters: filtersOf(search),
    grouping: isGrouped(search) ? [OWNER] : [],
    sorting: [{ id: column, desc }],
  }
}

export function ownerOf({ repo }: ProjectSummary) {
  return repo.split("/")[0]
}

// Every licence in the list, for the choice of one.
export function licencesOf(projects: ProjectSummary[]) {
  return [...new Set(projects.flatMap(({ licences }) => licences))].sort()
}

// Every category in the list, for the choice of one.
export function categoriesOf(projects: ProjectSummary[]) {
  return [...new Set(projects.flatMap(({ category }) => category ?? []))].sort()
}

function byNumber(one: ProjectRow, other: ProjectRow, column: string) {
  return one.getValue<number>(column) - other.getValue<number>(column)
}

function byText(one: ProjectRow, other: ProjectRow, column: string) {
  return one
    .getValue<string>(column)
    .localeCompare(other.getValue<string>(column), "en")
}

function hasAtLeast(row: ProjectRow, column: string, least: string) {
  return (row.getValue<number | undefined>(column) ?? -1) >= Number(least)
}

function mentions({ repo, github }: ProjectSummary, text: string) {
  const needle = text.trim().toLowerCase()
  return `${repo} ${github?.description ?? ""}`.toLowerCase().includes(needle)
}

function distinct(rows: Group["rows"], column: "lemmas" | "ready") {
  return new Set(rows.flatMap(({ original }) => original[column])).size
}

// No repository of the row, or of the author, is on GitHub any more.
export function isGone(row: ProjectRow): boolean {
  return row.subRows.length
    ? row.subRows.every(isGone)
    : row.original.github === null
}

function sumOfKnown<TRow>({
  rows,
  getValue,
}: {
  rows: ReadonlyArray<TRow>
  getValue: (row: TRow) => unknown
}) {
  const known = rows.map(getValue).filter((value) => typeof value === "number")
  return known.length ? known.reduce((sum, value) => sum + value, 0) : undefined
}

function licenceText(licences: string[]) {
  return licences.join(", ") || undefined
}

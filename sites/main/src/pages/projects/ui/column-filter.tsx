import type { ProjectSummary } from "@site/shared/lemma"

import { Choice } from "@/shared/ui/choice"
import type { ChoiceOption } from "@/shared/ui/choice"
import { FilterField } from "@/shared/ui/filter-field"

import {
  AT_LEAST,
  COLUMN_COPY,
  NONE,
  PUSHED_WITHIN_DAYS,
  ProjectColumn,
} from "../config/columns"
import type { ProjectsSearch } from "../lib/projects-search"
import { categoriesOf, licencesOf } from "../lib/projects-table"

const ANY: ChoiceOption = { value: "", label: "Any" }

interface ColumnFilterProps {
  column: ProjectColumn
  projects: ProjectSummary[]
  search: ProjectsSearch
  onChange: (search: ProjectsSearch) => void
}

export function ColumnFilter({
  column,
  projects,
  search,
  onChange,
}: ColumnFilterProps) {
  const value = search[column] ?? ""

  function handleChange(next: string) {
    onChange({ ...search, [column]: next || undefined })
  }

  if (column === ProjectColumn.REPOSITORY)
    return (
      <FilterField
        label="Name or description"
        value={value}
        onChange={handleChange}
      />
    )
  return (
    <Choice
      label={`Filter by ${COLUMN_COPY[column].label.toLowerCase()}`}
      value={value}
      options={[ANY, ...optionsOf(column, projects)]}
      active={value !== ""}
      onChange={handleChange}
    />
  )
}

function optionsOf(
  column: ProjectColumn,
  projects: ProjectSummary[]
): ChoiceOption[] {
  switch (column) {
    case ProjectColumn.CATEGORY:
      return [
        ...categoriesOf(projects).map((name) => ({ value: name, label: name })),
        { value: NONE, label: "Not listed" },
      ]
    case ProjectColumn.LICENCE:
      return [
        ...licencesOf(projects).map((name) => ({ value: name, label: name })),
        { value: NONE, label: "None found" },
      ]
    case ProjectColumn.PUSHED:
      return PUSHED_WITHIN_DAYS.map((days) => ({
        value: String(days),
        label: days === 1 ? "Last day" : `${days} days`,
      }))
    default:
      return (AT_LEAST[column] ?? []).map((least) => ({
        value: String(least),
        label: `${least}+`,
      }))
  }
}

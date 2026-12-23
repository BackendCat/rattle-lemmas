export const ProjectColumn = {
  REPOSITORY: "repository",
  CATEGORY: "category",
  LEMMAS: "lemmas",
  READY: "ready",
  LICENCE: "licence",
  STARS: "stars",
  PUSHED: "pushed",
} as const
export type ProjectColumn = (typeof ProjectColumn)[keyof typeof ProjectColumn]

// The order on the page.
export const PROJECT_COLUMNS: ProjectColumn[] = Object.values(ProjectColumn)

// Said of every column that counts lemmas.
const ONCE =
  "For an author each lemma counts once, so the repositories can add up to more."

interface ColumnCopy {
  label: string
  meaning: string
  // Numbers and dates start from the largest and stand on the right.
  isFigure: boolean
}

export const COLUMN_COPY: Record<ProjectColumn, ColumnCopy> = {
  [ProjectColumn.REPOSITORY]: {
    label: "Repository",
    meaning: "Owner, name and description on GitHub",
    isFigure: false,
  },
  [ProjectColumn.CATEGORY]: {
    label: "Category",
    meaning: "What it is for, as Rattle Index sorts it",
    isFigure: false,
  },
  [ProjectColumn.LEMMAS]: {
    label: "Lemmas",
    meaning: `Lemmas of this index that have a proof there. ${ONCE}`,
    isFigure: true,
  },
  [ProjectColumn.READY]: {
    label: "Ready",
    meaning: `How many of them you can import from Rattle or this library, or paste. The rest you can only read in a project. ${ONCE}`,
    isFigure: true,
  },
  [ProjectColumn.LICENCE]: {
    label: "Licence",
    meaning: "Licences of the files with the proofs",
    isFigure: false,
  },
  [ProjectColumn.STARS]: {
    label: "Stars",
    meaning: "Stars on GitHub",
    isFigure: true,
  },
  [ProjectColumn.PUSHED]: {
    label: "Last push",
    meaning: "The last push to any branch",
    isFigure: true,
  },
}

// Filters by the least number to show.
export const AT_LEAST: Partial<Record<ProjectColumn, number[]>> = {
  [ProjectColumn.LEMMAS]: [2, 5, 10, 20],
  [ProjectColumn.READY]: [1, 5, 10],
  [ProjectColumn.STARS]: [1, 10, 50],
}

// Filters by the age of the last push, counted from the day GitHub was read.
export const PUSHED_WITHIN_DAYS = [1, 3, 7, 30]

// Stands in a filter for a missing value.
export const NONE = "none"

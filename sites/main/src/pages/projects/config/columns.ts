export const ProjectColumn = {
  REPOSITORY: "repository",
  LEMMAS: "lemmas",
  IMPORTABLE: "importable",
  LINK_ONLY: "link-only",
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
  [ProjectColumn.LEMMAS]: {
    label: "Lemmas",
    meaning: `Lemmas of this index that have a proof there. ${ONCE}`,
    isFigure: true,
  },
  [ProjectColumn.IMPORTABLE]: {
    label: "Importable",
    meaning: `How many of them you can import from Rattle or this library. ${ONCE}`,
    isFigure: true,
  },
  [ProjectColumn.LINK_ONLY]: {
    label: "Link only",
    meaning: `How many of them you can only read in a project. ${ONCE}`,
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
  [ProjectColumn.IMPORTABLE]: [1, 5, 10],
  [ProjectColumn.LINK_ONLY]: [1, 3, 5],
  [ProjectColumn.STARS]: [1, 10, 50],
}

// Filters by the age of the last push, counted from the day GitHub was read.
export const PUSHED_WITHIN_DAYS = [1, 3, 7, 30]

export const NO_LICENCE = "none"

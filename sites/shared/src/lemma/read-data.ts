import { DATA_DIRECTORY } from "../config/index.ts"
import { pasteOf } from "./files.ts"
import type {
  KindModules,
  Lemma,
  LemmaSummary,
  Manifest,
  ModuleList,
  Project,
  ProjectList,
  TopLemma,
} from "./types.ts"

export function readManifest() {
  return readRequired<Manifest>("data/manifest.json")
}

export function readBrowse() {
  return readRequired<KindModules[]>("data/browse.json")
}

export function readModule(kind: string, moduleSlug: string) {
  return readJson<ModuleList>(`data/browse/${kind}/${moduleSlug}.json`)
}

export function readTop() {
  return readRequired<TopLemma[]>("data/top.json")
}

export function readProjects() {
  return readRequired<ProjectList>("data/projects.json")
}

export function readProject(repo: string) {
  return readJson<Project>(`data/projects/${repo}.json`)
}

export function lemmaJsonPath(slug: string) {
  return `/api/v1/lemma/${slug}.json`
}

// An old id leads to the lemma that has its new name.
export async function readLemma(slug: string) {
  const read = (name: string) => readJson<Lemma>(lemmaJsonPath(name).slice(1))
  const lemma = await read(slug)
  if (lemma) return lemma
  const redirects = await readRequired<Record<string, string>>("redirects.json")
  return Object.hasOwn(redirects, slug) ? read(redirects[slug]) : undefined
}

// For a lemma without an import, suggest a related lemma with an example or import.
export async function readReadyLemma(lemma: Lemma) {
  if (pasteOf(lemma)) return undefined
  const ready =
    await readRequired<Record<string, LemmaSummary>>("data/ready.json")
  return Object.hasOwn(ready, lemma.id) ? ready[lemma.id] : undefined
}

async function readRequired<TData>(path: string) {
  const data = await readJson<TData>(path)
  if (data === undefined) throw new Error(`Missing ${path}`)
  return data
}

// Prerendering reads the generated files from disk, the browser fetches the
// same files from the root of the site. Returns undefined for a missing one.
async function readJson<TData>(path: string): Promise<TData | undefined> {
  if (import.meta.env.SSR) return readLocalJson<TData>(`${DATA_DIRECTORY}/${path}`)
  const response = await fetch(`/${path}`)
  if (response.status === 404) return undefined
  if (!response.ok)
    throw new Error(`Failed to load ${path}: ${response.status}`)
  return (await response.json()) as TData
}

export async function readLocalJson<TData>(path: string) {
  const { readFile } = await import("node:fs/promises")
  const text = await readFile(path, "utf8").catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return undefined
    throw error
  })
  return text === undefined ? undefined : (JSON.parse(text) as TData)
}

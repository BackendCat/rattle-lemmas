import { DATA_DIRECTORY } from "../config/index.ts"
import type { KindModules, Lemma, Manifest, ModuleList } from "./types.ts"

export function readManifest() {
  return readRequired<Manifest>("data/manifest.json")
}

export function readBrowse() {
  return readRequired<KindModules[]>("data/browse.json")
}

export function readModule(kind: string, moduleSlug: string) {
  return readJson<ModuleList>(`data/browse/${kind}/${moduleSlug}.json`)
}

export function lemmaJsonPath(slug: string) {
  return `/api/v1/lemma/${slug}.json`
}

export async function readLemma(slug: string) {
  return readJson<Lemma>(lemmaJsonPath(slug).slice(1))
}

export function readRedirects() {
  return readRequired<Record<string, string>>("redirects.json")
}

async function readRequired<TData>(path: string) {
  const data = await readJson<TData>(path)
  if (data === undefined) throw new Error(`Missing ${path}`)
  return data
}

// Prerendering reads the generated files from disk, the browser fetches the
// same files from the root of the site. Returns undefined for a missing one.
async function readJson<TData>(path: string): Promise<TData | undefined> {
  if (import.meta.env.SSR) {
    const { readFile } = await import("node:fs/promises")
    const text = await readFile(`${DATA_DIRECTORY}/${path}`, "utf8").catch(
      () => undefined
    )
    return text === undefined ? undefined : (JSON.parse(text) as TData)
  }
  const response = await fetch(`/${path}`)
  if (response.status === 404) return undefined
  if (!response.ok)
    throw new Error(`Failed to load ${path}: ${response.status}`)
  return (await response.json()) as TData
}

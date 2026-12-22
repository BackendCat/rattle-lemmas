import { readFileSync, readdirSync } from "node:fs"
import { basename, resolve } from "node:path"
import { defineConfig } from "vite"
import { DATA_DIRECTORY, MAIN_BASE } from "@site/shared/config"
import type { KindModules } from "@site/shared/lemma"
import { siteConfig } from "@site/shared/vite"

const DATA = resolve(import.meta.dirname, DATA_DIRECTORY)
const LIMIT = Number(process.env.PRERENDER_LIMIT ?? Infinity)

export default defineConfig(siteConfig({ base: MAIN_BASE, pages: pages() }))

// Lemma and catalog pages have path parameters, so Start cannot discover them.
function pages() {
  const browse = JSON.parse(
    readFileSync(`${DATA}/data/browse.json`, "utf8")
  ) as KindModules[]
  const lists = browse.flatMap(({ kind, modules }) => [
    `/browse/${kind}/`,
    ...modules.map(({ slug }) => `/browse/${kind}/${slug}/`),
  ])
  const lemmas = readdirSync(`${DATA}/api/v1/lemma`)
    .slice(0, LIMIT)
    .map((name) => `/lemma/${basename(name, ".json")}/`)
  return [
    ...[...lists, ...lemmas].map((path) => ({ path })),
    // GitHub Pages serves 404.html for any miss on the whole site.
    {
      path: "/not-found/",
      prerender: { enabled: true, outputPath: "/404.html" },
    },
  ]
}

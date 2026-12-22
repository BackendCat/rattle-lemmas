import { SITE_ORIGIN } from "../src/config/constants.ts"
import { lemmaSlug } from "../src/lemma/slug.ts"
import type { KindModules, LemmaSummary, Project } from "../src/lemma/types.ts"

const PAGES = ["", "browse/", "top/", "projects/", "agents/", "designs/"]

export function sitemap(
  lemmas: LemmaSummary[],
  browse: KindModules[],
  projects: Project[]
) {
  const paths = [
    ...PAGES,
    ...browse.flatMap(({ kind, modules }) => [
      `browse/${kind}/`,
      ...modules.map(({ slug }) => `browse/${kind}/${slug}/`),
    ]),
    ...projects.map(({ repo }) => `projects/${repo}/`),
    ...lemmas.map(({ id }) => `lemma/${lemmaSlug(id)}/`),
  ]
  const urls = paths.map(
    (path) => `<url><loc>${SITE_ORIGIN}/${encodeURI(path)}</loc></url>`
  )
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`
}

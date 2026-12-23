import { useHydrated } from "@site/shared/react"
import { QueryMode } from "@site/shared/search"
import { createFileRoute, getRouteApi } from "@tanstack/react-router"

import { HomePage } from "@/pages/home"
import { pageHead } from "@/shared/lib/page-head"
import { readCatalogSearch } from "@/widgets/catalog"
import type { CatalogSearch } from "@/widgets/catalog"

interface HomeSearch extends CatalogSearch {
  q?: string
  as?: QueryMode
}

const MODES = new Set<string>(Object.values(QueryMode))
const rootRoute = getRouteApi("__root__")

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): HomeSearch => ({
    ...readCatalogSearch(search),
    ...(typeof search.q === "string" && search.q && { q: search.q }),
    ...(typeof search.as === "string" &&
      MODES.has(search.as) && { as: search.as as QueryMode }),
  }),
  // Searches and filters live in the query; they are all this one page.
  head: () =>
    pageHead({
      title: "rattle-lemmas: has someone proved this already?",
      description:
        "Search Rattle and AnTT lemmas before you prove one yourself. Paste a goal and get a line to import or a proof to paste.",
      path: "/",
    }),
  component: HomeRoute,
})

function HomeRoute() {
  const navigate = Route.useNavigate()
  const manifest = rootRoute.useLoaderData()
  const search = Route.useSearch()
  // The prerendered page has no query; hydrate that same page, then apply it.
  const hydrated = useHydrated()
  const { q = "", as = QueryMode.AUTO, ...catalog } = hydrated ? search : {}

  function handleSearch(text: string, mode: QueryMode) {
    void navigate({
      search: {
        ...(text ? { q: text } : catalog),
        ...(mode !== QueryMode.AUTO && { as: mode }),
      },
      replace: true,
    })
  }

  return (
    <HomePage
      manifest={manifest}
      text={q}
      mode={as}
      catalog={catalog}
      onSearch={handleSearch}
    />
  )
}

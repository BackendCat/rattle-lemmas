import { LemmaKind, readTop } from "@site/shared/lemma"
import { useHydrated } from "@site/shared/react"
import { QueryMode } from "@site/shared/search"
import { createFileRoute, getRouteApi } from "@tanstack/react-router"

import { HomePage } from "@/pages/home"
import { pageHead } from "@/shared/lib/page-head"

type HomeSearch = { q?: string; as?: QueryMode }

const MODES = new Set<string>(Object.values(QueryMode))
const TOP_ROWS = 6
const rootRoute = getRouteApi("__root__")

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): HomeSearch => ({
    ...(typeof search.q === "string" && search.q && { q: search.q }),
    ...(typeof search.as === "string" &&
      MODES.has(search.as) && { as: search.as as QueryMode }),
  }),
  loader: async () => {
    const top = await readTop()
    return top
      .filter(({ kind }) => kind !== LemmaKind.PRIVATE)
      .slice(0, TOP_ROWS)
  },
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
  const { q = "", as = QueryMode.AUTO } = hydrated ? search : {}

  function handleSearch(text: string, mode: QueryMode) {
    void navigate({
      search: {
        ...(text && { q: text }),
        ...(mode !== QueryMode.AUTO && { as: mode }),
      },
      replace: true,
    })
  }

  return (
    <HomePage
      top={Route.useLoaderData()}
      manifest={manifest}
      text={q}
      mode={as}
      onSearch={handleSearch}
    />
  )
}

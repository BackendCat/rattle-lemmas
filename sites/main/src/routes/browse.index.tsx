import { LemmaKind, Topic, readBrowse } from "@site/shared/lemma"
import { useHydrated } from "@site/shared/react"
import { CatalogSort } from "@site/shared/search"
import { createFileRoute, getRouteApi } from "@tanstack/react-router"

import { BrowsePage } from "@/pages/browse"
import type { CatalogSearch } from "@/pages/browse"
import { pageHead } from "@/shared/lib/page-head"

const rootRoute = getRouteApi("__root__")

export const Route = createFileRoute("/browse/")({
  validateSearch: (search: Record<string, unknown>): CatalogSearch => ({
    ...only("kind", search.kind, Object.values(LemmaKind)),
    ...only("topic", search.topic, Object.values(Topic)),
    ...only("sort", search.sort, Object.values(CatalogSort)),
    ...(search.checked ? { checked: "1" } : {}),
    ...(typeof search.find === "string" && search.find
      ? { find: search.find }
      : {}),
    ...(Number(search.page) > 1 ? { page: String(search.page) } : {}),
  }),
  loader: () => readBrowse(),
  head: () =>
    pageHead({
      title: "Catalog - rattle-lemmas",
      description:
        "Every Rattle and AnTT lemma in the index, by topic and by what you can do with it.",
      path: "/browse/",
    }),
  component: BrowseRoute,
})

function only<TKey extends string, TValue extends string>(
  key: TKey,
  value: unknown,
  allowed: TValue[]
) {
  const found = allowed.find((item) => item === value)
  return (found ? { [key]: found } : {}) as { [K in TKey]?: TValue }
}

function BrowseRoute() {
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const { indexBytes } = rootRoute.useLoaderData()
  // The prerendered page has no filters; hydrate that page, then apply them.
  const hydrated = useHydrated()
  return (
    <BrowsePage
      kinds={Route.useLoaderData()}
      indexBytes={indexBytes}
      search={hydrated ? search : {}}
      onSearch={(next) => void navigate({ search: next, replace: true })}
    />
  )
}

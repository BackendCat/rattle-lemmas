import { useHydrated } from "@site/shared/react"
import { readBrowse } from "@site/shared/lemma"
import { createFileRoute } from "@tanstack/react-router"

import { BrowsePage, KindPage, ModulePage } from "@/pages/browse"
import { pageHead } from "@/shared/lib/page-head"

type BrowseSearch = { kind?: string; module?: string }

export const Route = createFileRoute("/browse")({
  validateSearch: (search: Record<string, unknown>): BrowseSearch => ({
    ...(typeof search.kind === "string" && { kind: search.kind }),
    ...(typeof search.module === "string" && { module: search.module }),
  }),
  loader: () => readBrowse(),
  head: () =>
    pageHead({
      title: "Browse - rattle-lemmas",
      description: "Every lemma, by what you can do with it.",
      mainPath: "/browse/",
    }),
  component: BrowseRoute,
})

// One prerendered page answers for every kind and module: hydrate it as it is,
// then apply the address.
function BrowseRoute() {
  const kinds = Route.useLoaderData()
  const search = Route.useSearch()
  const hydrated = useHydrated()
  const list = hydrated
    ? kinds.find(({ kind }) => kind === search.kind)
    : undefined

  if (!list) return <BrowsePage kinds={kinds} />
  if (search.module === undefined) return <KindPage list={list} />
  return <ModulePage kind={list.kind} slug={search.module} />
}

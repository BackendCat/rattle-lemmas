import { readBrowse } from "@site/shared/lemma"
import { createFileRoute } from "@tanstack/react-router"
import { useEffect } from "react"

import { BrowsePage } from "@/pages/browse"
import { pageHead } from "@/shared/lib/page-head"
import { readCatalogSearch } from "@/widgets/catalog"

export const Route = createFileRoute("/browse/")({
  validateSearch: readCatalogSearch,
  loader: () => readBrowse(),
  // It moves to the home page, so that is its address for search engines.
  head: () =>
    pageHead({
      title: "Catalog - rattle-lemmas",
      description:
        "Every Rattle and AnTT lemma in the index, by topic and by what you can do with it.",
      path: "/",
    }),
  component: BrowseRoute,
})

// Old links to the separate catalog page land on the home page's catalog.
function BrowseRoute() {
  const navigate = Route.useNavigate()
  const search = Route.useSearch()

  useEffect(() => {
    void navigate({ to: "/", search, replace: true })
  }, [navigate, search])

  return <BrowsePage kinds={Route.useLoaderData()} />
}

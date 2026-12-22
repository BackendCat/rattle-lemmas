import { readBrowse } from "@site/shared/lemma"
import { createFileRoute, notFound } from "@tanstack/react-router"

import { KIND_COPY } from "@/entities/lemma"
import { KindPage } from "@/pages/browse"
import { pageHead } from "@/shared/lib/page-head"

export const Route = createFileRoute("/browse/$kind/")({
  loader: async ({ params }) => {
    const kinds = await readBrowse()
    const list = kinds.find(({ kind }) => kind === params.kind)
    if (!list) throw notFound()
    return list
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { meaning, next } = KIND_COPY[loaderData.kind]
    return pageHead({
      title: `${meaning} - rattle-lemmas`,
      description: next,
      path: `/browse/${loaderData.kind}/`,
    })
  },
  component: KindRoute,
})

function KindRoute() {
  return <KindPage list={Route.useLoaderData()} />
}

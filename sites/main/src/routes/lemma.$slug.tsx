import {
  lemmaJsonPath,
  lemmaSlug,
  lemmaTitle,
  readLemma,
} from "@site/shared/lemma"
import { createFileRoute, notFound } from "@tanstack/react-router"

import { LemmaPage } from "@/pages/lemma"
import { pageHead } from "@/shared/lib/page-head"

export const Route = createFileRoute("/lemma/$slug")({
  loader: async ({ params }) => {
    const lemma = await readLemma(params.slug)
    if (!lemma) throw notFound()
    return lemma
  },
  head: ({ loaderData: lemma, params }) => {
    if (!lemma) return {}
    // An evidence record shows a declaration that has a page of its own.
    const { meta, links } = pageHead({
      title: `${lemmaTitle(lemma)} - rattle-lemmas`,
      description: lemma.statement ?? `Lemma ${lemma.id}`,
      path: `/lemma/${lemmaSlug(lemma.id)}/`,
    })
    const json = {
      rel: "alternate",
      type: "application/json",
      href: lemmaJsonPath(params.slug),
    }
    return { meta, links: [...links, json] }
  },
  component: LemmaRoute,
})

function LemmaRoute() {
  return (
    <LemmaPage lemma={Route.useLoaderData()} slug={Route.useParams().slug} />
  )
}

import {
  lemmaJsonPath,
  lemmaSlug,
  lemmaTitle,
  moduleOf,
  pageSlug,
  readLemma,
  readReadyLemma,
} from "@site/shared/lemma"
import { createFileRoute, notFound } from "@tanstack/react-router"

import { PLAIN_WORDS } from "@/entities/lemma"
import { LemmaPage } from "@/pages/lemma"
import { pageHead } from "@/shared/lib/page-head"

import { Route as rootRoute } from "./__root"

export const Route = createFileRoute("/lemma/$slug")({
  loader: async ({ params }) => {
    const lemma = await readLemma(params.slug)
    if (!lemma) throw notFound()
    return { lemma, ready: await readReadyLemma(lemma) }
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { lemma } = loaderData
    const { id, statement } = lemma
    const module = moduleOf(lemma)
    const words = PLAIN_WORDS[id]
    const formula = statement ?? `Lemma ${id}`
    // An evidence record shows a declaration that has a page of its own.
    const { meta, links } = pageHead({
      title: `${lemmaTitle(lemma)}${module ? ` in ${module}` : ""} - rattle-lemmas`,
      description: words ? `${words} ${formula}` : formula,
      path: `/lemma/${lemmaSlug(id)}/`,
    })
    const json = {
      rel: "alternate",
      type: "application/json",
      href: lemmaJsonPath(pageSlug(lemma)),
    }
    return { meta, links: [...links, json] }
  },
  component: LemmaRoute,
})

function LemmaRoute() {
  const { goneProjects } = rootRoute.useLoaderData()
  const { lemma, ready } = Route.useLoaderData()
  return <LemmaPage lemma={lemma} ready={ready} gone={new Set(goneProjects)} />
}

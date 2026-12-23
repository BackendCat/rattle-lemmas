import { readTop } from "@site/shared/lemma"
import { createFileRoute, getRouteApi } from "@tanstack/react-router"

import { PICTURES } from "@/entities/lemma"
import { AboutPage } from "@/pages/about"
import { pageHead } from "@/shared/lib/page-head"

const rootRoute = getRouteApi("__root__")

export const Route = createFileRoute("/about")({
  loader: async () => {
    const top = await readTop()
    const authors = new Map(top.map((lemma) => [lemma.id, lemma.authors]))
    return PICTURES.map((picture) => ({
      ...picture,
      authors: authors.get(picture.id) ?? 0,
    }))
  },
  head: () =>
    pageHead({
      title: "About - rattle-lemmas",
      description:
        "What Rattle, AnTT and a lemma are, which lemmas people prove again and again, what the marks mean and where the lemmas come from.",
      path: "/about/",
    }),
  component: AboutRoute,
})

function AboutRoute() {
  return (
    <AboutPage
      manifest={rootRoute.useLoaderData()}
      pictures={Route.useLoaderData()}
    />
  )
}

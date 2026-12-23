import { readTop } from "@site/shared/lemma"
import { createFileRoute } from "@tanstack/react-router"

import { TopPage } from "@/pages/top"
import { pageHead } from "@/shared/lib/page-head"

import { Route as rootRoute } from "./__root"

export const Route = createFileRoute("/top")({
  loader: () => readTop(),
  head: () =>
    pageHead({
      title: "Top lemmas - rattle-lemmas",
      description:
        "The Rattle and AnTT lemmas people prove again most often, with the import or proof to use instead.",
      path: "/top/",
    }),
  component: TopRoute,
})

function TopRoute() {
  const { repeated } = rootRoute.useLoaderData()
  return <TopPage lemmas={Route.useLoaderData()} repeated={repeated} />
}

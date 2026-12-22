import { readTop } from "@site/shared/lemma"
import { createFileRoute } from "@tanstack/react-router"

import { TopPage } from "@/pages/top"
import { pageHead } from "@/shared/lib/page-head"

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
  return <TopPage lemmas={Route.useLoaderData()} />
}

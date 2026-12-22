import { createFileRoute } from "@tanstack/react-router"

import { LemmaPage } from "@/pages/lemma"

export const Route = createFileRoute("/lemma")({
  validateSearch: (search: Record<string, unknown>): { id?: string } =>
    typeof search.id === "string" ? { id: search.id } : {},
  head: () => ({
    meta: [
      { title: "Lemma - rattle-lemmas" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LemmaRoute,
})

function LemmaRoute() {
  return <LemmaPage slug={Route.useSearch().id} />
}

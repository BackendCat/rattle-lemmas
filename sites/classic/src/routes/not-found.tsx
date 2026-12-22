import { createFileRoute } from "@tanstack/react-router"

import { NotFoundPage } from "@/pages/not-found"

export const Route = createFileRoute("/not-found")({
  validateSearch: (search: Record<string, unknown>): { from?: string } =>
    typeof search.from === "string" ? { from: search.from } : {},
  head: () => ({
    meta: [
      { title: "Page not found - rattle-lemmas" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NotFoundRoute,
})

function NotFoundRoute() {
  return <NotFoundPage requested={Route.useSearch().from} />
}

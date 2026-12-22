import { CLASSIC_BASE } from "@site/shared/config"
import { createFileRoute } from "@tanstack/react-router"

import { NotFoundPage } from "@/pages/not-found"

const HERE = "/not-found/"

// Prerendered as 404.html, which GitHub Pages returns for every miss, the
// classic design's too. Before hydration the script moves the address to this
// route, keeping the requested path in ?from=, so the client renders the same
// page the HTML contains.
const MOVE_TO_THIS_ROUTE = `
if (location.pathname.startsWith("${CLASSIC_BASE}")) {
  const lemma = location.pathname.match(/^\\/classic\\/lemma\\/([^/]+)\\/?$/)
  location.replace(lemma
    ? "${CLASSIC_BASE}lemma/?id=" + lemma[1]
    : "${CLASSIC_BASE}not-found/?from=" + encodeURIComponent(location.pathname))
} else if (location.pathname !== "${HERE}") {
  history.replaceState(null, "", "${HERE}?from=" + encodeURIComponent(location.pathname + location.search))
}`

export const Route = createFileRoute("/not-found")({
  validateSearch: (search: Record<string, unknown>): { from?: string } =>
    typeof search.from === "string" ? { from: search.from } : {},
  head: () => ({
    meta: [
      { title: "Page not found - rattle-lemmas" },
      { name: "robots", content: "noindex" },
    ],
    scripts: [{ children: MOVE_TO_THIS_ROUTE }],
  }),
  component: NotFoundRoute,
})

function NotFoundRoute() {
  return <NotFoundPage requested={Route.useSearch().from} />
}

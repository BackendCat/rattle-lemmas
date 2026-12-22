import { createFileRoute, getRouteApi } from "@tanstack/react-router"

import { AgentsPage } from "@/pages/agents"
import { pageHead } from "@/shared/lib/page-head"

const rootRoute = getRouteApi("__root__")

export const Route = createFileRoute("/agents")({
  head: () =>
    pageHead({
      title: "For agents - rattle-lemmas",
      description:
        "Search Rattle and AnTT lemmas from the command line, over MCP, or by fetching the index as JSON.",
      mainPath: "/agents/",
    }),
  component: AgentsRoute,
})

function AgentsRoute() {
  return <AgentsPage manifest={rootRoute.useLoaderData()} />
}

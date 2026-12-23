import { readProjects } from "@site/shared/lemma"
import { useHydrated } from "@site/shared/react"
import { createFileRoute } from "@tanstack/react-router"

import { ProjectsPage, readProjectsSearch } from "@/pages/projects"
import { pageHead } from "@/shared/lib/page-head"

const WHOLE_TABLE = {}

export const Route = createFileRoute("/projects/")({
  validateSearch: readProjectsSearch,
  loader: () => readProjects(),
  head: () =>
    pageHead({
      title: "Projects - rattle-lemmas",
      description:
        "The public Rattle repositories where lemmas in this index were found proved.",
      path: "/projects/",
    }),
  component: ProjectsRoute,
})

function ProjectsRoute() {
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  // The prerendered page has no query; hydrate that same page, then apply it.
  const hydrated = useHydrated()

  return (
    <ProjectsPage
      list={Route.useLoaderData()}
      search={hydrated ? search : WHOLE_TABLE}
      onSearch={(next) =>
        void navigate({ search: next, replace: true, resetScroll: false })
      }
    />
  )
}

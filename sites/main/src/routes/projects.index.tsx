import { readProjects } from "@site/shared/lemma"
import { createFileRoute } from "@tanstack/react-router"

import { ProjectsPage } from "@/pages/projects"
import { pageHead } from "@/shared/lib/page-head"

export const Route = createFileRoute("/projects/")({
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
  return <ProjectsPage projects={Route.useLoaderData()} />
}

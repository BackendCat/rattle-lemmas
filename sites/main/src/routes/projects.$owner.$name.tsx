import { readProject } from "@site/shared/lemma"
import { createFileRoute, notFound } from "@tanstack/react-router"

import { ProjectPage } from "@/pages/projects"
import { pageHead } from "@/shared/lib/page-head"

export const Route = createFileRoute("/projects/$owner/$name")({
  loader: async ({ params }) => {
    const project = await readProject(`${params.owner}/${params.name}`)
    if (!project) throw notFound()
    return project
  },
  head: ({ loaderData: project }) => {
    if (!project) return {}
    const { repo, lemmas } = project
    return pageHead({
      title: `${repo} - rattle-lemmas`,
      description: `Lemmas with a proof in ${repo}: ${lemmas.map(({ name }) => name).join(", ")}`,
      path: `/projects/${repo}/`,
    })
  },
  component: ProjectRoute,
})

function ProjectRoute() {
  return <ProjectPage project={Route.useLoaderData()} />
}

import { readModule } from "@site/shared/lemma"
import { createFileRoute, notFound } from "@tanstack/react-router"

import { ModulePage } from "@/pages/browse"
import { pageHead } from "@/shared/lib/page-head"

export const Route = createFileRoute("/browse/$kind/$module")({
  loader: async ({ params }) => {
    const list = await readModule(params.kind, params.module)
    if (!list) throw notFound()
    return list
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return {}
    const { module, items } = loaderData
    return pageHead({
      title: `${module} - rattle-lemmas`,
      description: `Lemmas in ${module}: ${items.map(({ name }) => name).join(", ")}`,
      path: `/browse/${params.kind}/${params.module}/`,
    })
  },
  component: ModuleRoute,
})

function ModuleRoute() {
  return <ModulePage list={Route.useLoaderData()} />
}

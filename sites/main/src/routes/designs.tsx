import { createFileRoute } from "@tanstack/react-router"

import { DesignsPage } from "@/pages/designs"
import { pageHead } from "@/shared/lib/page-head"

export const Route = createFileRoute("/designs")({
  head: () =>
    pageHead({
      title: "How the design changed - rattle-lemmas",
      description:
        "Three earlier versions of this site, and the two that are live.",
      path: "/designs/",
    }),
  component: DesignsPage,
})

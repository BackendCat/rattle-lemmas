import { SITE_ORIGIN } from "@site/shared/config"

type PageHead = {
  title: string
  description: string
  // The same page of the main design.
  mainPath: string
}

export function pageHead({ title, description, mainPath }: PageHead) {
  return {
    meta: [{ title }, { name: "description", content: description }],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}${mainPath}` }],
  }
}

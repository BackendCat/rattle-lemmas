import { SITE_ORIGIN } from "@site/shared/config"

interface PageHead {
  title: string
  description: string
  // From the root of the site, with both slashes.
  path: string
}

const DESCRIPTION_LENGTH = 200
const SOCIAL_IMAGE = `${SITE_ORIGIN}/social.png`

export function pageHead({ title, description, path }: PageHead) {
  const url = `${SITE_ORIGIN}${path}`
  const summary = shorten(description)
  return {
    meta: [
      { title },
      { name: "description", content: summary },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "rattle-lemmas" },
      { property: "og:title", content: title },
      { property: "og:description", content: summary },
      { property: "og:url", content: url },
      { property: "og:image", content: SOCIAL_IMAGE },
      { property: "og:image:width", content: "1280" },
      { property: "og:image:height", content: "640" },
      {
        property: "og:image:alt",
        content: "rattle-lemmas: a blue field with a striped rattlesnake",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: url }],
  }
}

function shorten(text: string) {
  if (text.length <= DESCRIPTION_LENGTH) return text
  return `${text.slice(0, text.lastIndexOf(" ", DESCRIPTION_LENGTH))} ...`
}

import { CLASSIC_BASE } from "@site/shared/config"
import { siteConfig } from "@site/shared/vite"
import { defineConfig } from "vite"

const PAGES = ["/", "/browse/", "/agents/", "/lemma/", "/not-found/"]

export default defineConfig(
  siteConfig({ base: CLASSIC_BASE, pages: PAGES.map((path) => ({ path })) })
)

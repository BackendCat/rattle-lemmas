import { existsSync, createReadStream } from "node:fs"
import { join, resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import type { Plugin, UserConfig } from "vite"

const REPOSITORY = resolve(import.meta.dirname, "../../..")
const DATA = resolve(import.meta.dirname, "../data")
const CONCURRENCY = 6

interface PrerenderedPage {
  path: string
  prerender?: { enabled: boolean; outputPath: string }
}

interface SiteOptions {
  base: string
  pages: PrerenderedPage[]
}

// What the two applications build with. The package's own modules are bundled
// from the repository above this workspace.
export function siteConfig({ base, pages }: SiteOptions): UserConfig {
  return {
    base,
    resolve: { tsconfigPaths: true },
    server: { fs: { allow: [REPOSITORY] } },
    worker: { format: "es" },
    plugins: [
      serveData(),
      tailwindcss(),
      tanstackStart({
        prerender: {
          enabled: true,
          crawlLinks: false,
          failOnError: true,
          concurrency: CONCURRENCY,
        },
        pages,
      }),
      viteReact(),
    ],
  }
}

// The join step puts the data beside the built applications. While developing,
// the same addresses are answered from the generated folder.
function serveData(): Plugin {
  return {
    name: "site-data",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const { pathname } = new URL(request.url ?? "/", "http://localhost")
        const path = join(DATA, decodeURIComponent(pathname))
        const isData = /^\/(api|data)\//.test(pathname)
        if (!isData || !path.startsWith(DATA) || !existsSync(path)) next()
        else createReadStream(path).pipe(response)
      })
    },
  }
}

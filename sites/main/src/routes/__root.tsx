import { readManifest } from "@site/shared/lemma"
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router"
import type { ReactNode } from "react"

import { THEME_SCRIPT } from "@/features/theme"
import { NotFoundPage } from "@/pages/not-found"
import { SiteFooter, SiteHeader } from "@/widgets/site-chrome"

import appCss from "../styles.css?url"

export const Route = createRootRoute({
  loader: () => readManifest(),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#2f5bd3" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      // The .ico is for what does not read SVG, search results among them.
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
  }),
  shellComponent: RootDocument,
  component: RootLayout,
  notFoundComponent: () => <NotFoundPage />,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="min-h-svh">
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function RootLayout() {
  return (
    <div className="flex min-h-svh flex-col overflow-x-clip">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-card focus:p-2"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main
        id="main"
        className="mx-auto w-full max-w-[80rem] flex-1 px-4 lg:px-6"
      >
        <Outlet />
      </main>
      <SiteFooter manifest={Route.useLoaderData()} />
    </div>
  )
}

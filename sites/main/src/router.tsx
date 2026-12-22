import { createRouter } from "@tanstack/react-router"

import { routeTree } from "./routeTree.gen"

export function getRouter() {
  return createRouter({
    routeTree,
    basepath: import.meta.env.BASE_URL,
    // Prerendered pages live at <path>/index.html; GitHub Pages redirects the
    // slashless form, so links carry the slash from the start.
    trailingSlash: "always",
    scrollRestoration: true,
    defaultPreload: "intent",
    // The data changes only with a new deployment.
    defaultStaleTime: Infinity,
    // Search values are raw text. The default JSON parsing turns ?q=true into
    // a boolean and ?q=123 into a number.
    parseSearch: (search) => Object.fromEntries(new URLSearchParams(search)),
    stringifySearch: (search) => {
      const params = new URLSearchParams(
        Object.entries(search).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string"
        )
      ).toString()
      return params ? `?${params}` : ""
    },
  })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}

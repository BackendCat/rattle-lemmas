// Serves the joined site the way GitHub Pages does: directory index.html, a
// redirect to the trailing slash and 404.html for misses. Local preview only.
import { createReadStream, statSync } from "node:fs"
import { createServer } from "node:http"
import type { ServerResponse } from "node:http"
import { extname, join, normalize } from "node:path"

import { DIST } from "./paths.mts"

const PORT = Number(process.env.PORT ?? 4793)
const TYPES: Record<string, string> = {
  ".css": "text/css",
  ".gz": "application/gzip",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript",
  ".json": "application/json",
  ".jsonl": "application/octet-stream",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
}
const MISSING = join(DIST, "404.html")

createServer((request, response) => {
  const { pathname, search } = new URL(request.url ?? "/", "http://localhost")
  const path = join(DIST, normalize(decodeURIComponent(pathname)))
  const stat = path.startsWith(DIST)
    ? statSync(path, { throwIfNoEntry: false })
    : undefined
  if (stat?.isFile()) return send(response, 200, path)
  if (!stat?.isDirectory()) return send(response, 404, MISSING)
  if (!pathname.endsWith("/")) {
    response.writeHead(301, { location: `${pathname}/${search}` })
    return response.end()
  }
  const index = join(path, "index.html")
  if (statSync(index, { throwIfNoEntry: false })) send(response, 200, index)
  else send(response, 404, MISSING)
}).listen(PORT, () => console.log(`http://localhost:${PORT}/`))

function send(response: ServerResponse, status: number, path: string) {
  response.writeHead(status, {
    "content-type": TYPES[extname(path)] ?? "application/octet-stream",
    "cache-control": "max-age=600",
  })
  createReadStream(path).pipe(response)
}

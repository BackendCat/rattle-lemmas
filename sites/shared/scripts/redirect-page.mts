import { SITE_ORIGIN } from "../src/config/constants.ts"

// Slugs hold only URL-safe characters, so nothing here needs escaping.
export function redirectPage(slug: string) {
  const path = `/lemma/${slug}/`
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>This lemma has a new name</title>
<link rel="canonical" href="${SITE_ORIGIN}${path}">
<meta http-equiv="refresh" content="0; url=${path}">
</head>
<body><a href="${path}">This lemma has a new name</a></body>
</html>
`
}

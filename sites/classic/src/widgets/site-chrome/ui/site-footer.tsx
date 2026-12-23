import {
  MAIN_BASE,
  REPOSITORY_URL,
  UPSTREAM_REPOSITORY_URL,
} from "@site/shared/config"
import { shortCommit } from "@site/shared/lemma"
import type { Manifest } from "@site/shared/lemma"

type SiteFooterProps = {
  manifest: Manifest
}

export function SiteFooter({ manifest }: SiteFooterProps) {
  const { version, commit, rattleCommit } = manifest
  return (
    <footer className="axis-grid mx-auto mt-24 w-full max-w-[82.5rem] gap-y-2 px-4 pb-10 text-[14px] text-muted-foreground max-lg:block lg:px-5">
      <p className="axis-given">Not an official Rattle or Anthropic site.</p>
      <p className="axis-wanted max-lg:pt-2">
        <a
          className="prose-link"
          href={`${REPOSITORY_URL}/releases/tag/v${version}`}
        >
          v{version}
        </a>{" "}
        · index{" "}
        <a
          className="font-mono prose-link"
          href={`${REPOSITORY_URL}/tree/${commit}`}
        >
          {shortCommit(commit)}
        </a>{" "}
        · Rattle{" "}
        <a
          className="font-mono prose-link"
          href={`${UPSTREAM_REPOSITORY_URL}/tree/${rattleCommit}`}
        >
          {shortCommit(rattleCommit)}
        </a>{" "}
        ·{" "}
        <a
          className="prose-link"
          href={`${REPOSITORY_URL}/blob/${commit}/LICENSE`}
        >
          Licence
        </a>{" "}
        and{" "}
        <a
          className="prose-link"
          href={`${REPOSITORY_URL}/blob/${commit}/NOTICE`}
        >
          notices
        </a>
        <span className="block pt-1">
          This is the classic design.{" "}
          <a className="prose-link" href={MAIN_BASE}>
            Open the main one
          </a>
        </span>
      </p>
    </footer>
  )
}

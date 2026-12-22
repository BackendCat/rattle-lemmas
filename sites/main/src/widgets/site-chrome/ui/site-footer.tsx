import {
  CLASSIC_BASE,
  REPOSITORY_URL,
  UPSTREAM_REPOSITORY_URL,
} from "@site/shared/config"
import { shortCommit } from "@site/shared/lemma"
import type { Manifest } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"

import { Logo } from "@/shared/ui/logo-mark"

const FOOTER_LINK = "text-soft-foreground hover:text-foreground hover:underline"

type SiteFooterProps = {
  manifest: Manifest
}

export function SiteFooter({ manifest }: SiteFooterProps) {
  const { version, commit, rattle } = manifest
  const links = [
    {
      label: `Version ${version}`,
      href: `${REPOSITORY_URL}/releases/tag/v${version}`,
    },
    {
      label: `Checked with Rattle ${shortCommit(rattle)}`,
      href: `${UPSTREAM_REPOSITORY_URL}/tree/${rattle}`,
    },
    { label: "Licence", href: `${REPOSITORY_URL}/blob/${commit}/LICENSE` },
    { label: "Notices", href: `${REPOSITORY_URL}/blob/${commit}/NOTICE` },
    { label: "GitHub", href: REPOSITORY_URL },
  ]
  return (
    <footer className="mx-auto mt-20 w-full max-w-[80rem] px-4 pb-8 text-[14px] text-muted-foreground lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t pt-6">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Logo />
          Not an official Rattle or Anthropic site.
        </p>
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {links.map(({ label, href }) => (
            <li key={label}>
              <a href={href} className={FOOTER_LINK}>
                {label}
              </a>
            </li>
          ))}
        </ul>
        <p className="w-full">
          This site has a second design:{" "}
          <a href={CLASSIC_BASE} className={FOOTER_LINK}>
            open classic
          </a>{" "}
          or{" "}
          <Link to="/designs/" className={FOOTER_LINK}>
            see how the design changed
          </Link>
          .
        </p>
      </div>
    </footer>
  )
}

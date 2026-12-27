import { TEST_ID } from "@site/shared/config"
import { KIND_ORDER } from "@site/shared/lemma"
import type { Manifest } from "@site/shared/lemma"
import type { CatalogItem, CatalogPage } from "@site/shared/search"
import { Link } from "@tanstack/react-router"
import { useState } from "react"

import { KIND_COPY, LemmaRow, ModuleParametersNote } from "@/entities/lemma"
import { IndexLoading } from "@/features/search"
import { BeadLoader } from "@/shared/ui/brand/bead-loader"
import { CopyButton } from "@/shared/ui/copy-field"
import { LINK_BUTTON } from "@/shared/ui/pill"

interface CatalogRowsProps {
  list: CatalogPage | undefined
  manifest: Manifest
}

export function CatalogRows({ list, manifest }: CatalogRowsProps) {
  const [manual, setManual] = useState<CatalogItem>()
  if (!list)
    return (
      <>
        <p
          role="status"
          className="flex items-center gap-4 surface p-6 text-soft-foreground"
        >
          <BeadLoader />
          <IndexLoading bytes={manifest.indexBytes} />
        </p>
        <noscript>
          <p className="px-1 pt-4">Without JavaScript, open a list by kind:</p>
          <ul className="px-1 pt-2">
            {KIND_ORDER.map((kind) => (
              <li key={kind}>
                <a className="prose-link" href={`/browse/${kind}/`}>
                  {KIND_COPY[kind].meaning},{" "}
                  {manifest.kinds[kind].toLocaleString("en")}
                </a>
              </li>
            ))}
          </ul>
        </noscript>
      </>
    )
  if (!list.items.length)
    return (
      <div className="flex flex-col items-start gap-4 surface p-6">
        <p className="text-soft-foreground">
          No lemma fits all of these filters.
        </p>
        <Link to="/" search={{}} resetScroll={false} className={LINK_BUTTON}>
          Clear filters
        </Link>
      </div>
    )
  return (
    <ul className="flex below-sticky flex-col gap-2.5">
      {list.items.map((item) => (
        <li key={item.id} data-testid={TEST_ID.CATALOG_ROW}>
          <LemmaRow
            lemma={item}
            action={
              <PasteButton item={item} onFailure={() => setManual(item)} />
            }
          >
            {item === manual || item.notice || (item.paste && item.moduleParameters) ? (
              <>
                {item === manual ? (
                  <code className="block [overflow-wrap:anywhere] whitespace-pre-wrap select-all">
                    {item.paste}
                  </code>
                ) : null}
                {item.notice ? <p>{item.notice}</p> : null}
                {item.paste && item.moduleParameters ? (
                  <ModuleParametersNote parameters={item.moduleParameters} brief />
                ) : null}
              </>
            ) : null}
          </LemmaRow>
        </li>
      ))}
    </ul>
  )
}

function PasteButton({
  item,
  onFailure,
}: {
  item: CatalogItem
  onFailure: () => void
}) {
  if (!item.paste) return null
  return (
    <span className="-mr-2">
      <CopyButton
        text={item.paste}
        onFailure={onFailure}
        label={`what to paste for ${item.name}`}
      />
    </span>
  )
}

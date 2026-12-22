import { PageHeading } from "@/shared/ui/page-heading"
import { SECTIONS } from "@/shared/config/sections"
import { SectionTile } from "@/shared/ui/section-tile"
import { LINK_BUTTON } from "@/shared/ui/pill"

import { DESIGNS } from "../config/designs"

const SCREENS = [
  { key: "home", label: "home page" },
  { key: "lemma", label: "lemma page" },
]

export function DesignsPage() {
  return (
    <>
      <PageHeading
        title="How the design changed"
        tile={<SectionTile icon={SECTIONS.DESIGNS.icon} />}
      >
        Five versions in order, each with its home page and the page of the same
        lemma. The last two are live.
      </PageHeading>
      <ol className="flex flex-col gap-4">
        {DESIGNS.map(({ key, title, about, live }) => (
          <li key={key} className="surface p-4.5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-4.5">
              <div className="min-w-0">
                <h2 className="text-[20px] leading-snug font-title">{title}</h2>
                <p className="text-soft-foreground">{about}</p>
              </div>
              {live ? (
                <a href={live.href} className={LINK_BUTTON}>
                  {live.label}
                </a>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {SCREENS.map((screen) => (
                <a key={screen.key} href={`/designs/${key}-${screen.key}.webp`}>
                  <img
                    src={`/designs/${key}-${screen.key}.webp`}
                    alt={`${title} design, ${screen.label}`}
                    width={1200}
                    height={750}
                    loading="lazy"
                    className="h-auto w-full rounded-xl"
                  />
                </a>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </>
  )
}

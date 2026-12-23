import type { ComponentType } from "react"

interface PageTileProps {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>
}

// The brand colour beside a page's title, as on the home page's field.
export function PageTile({ icon: Icon }: PageTileProps) {
  return (
    <span className="grid size-16 shrink-0 place-items-center rounded-[20px] bg-field text-on-field lg:size-19">
      <Icon aria-hidden className="size-8 lg:size-9" />
    </span>
  )
}

import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

type PanelProps = {
  title?: string
  note?: ReactNode
  id?: string
  children: ReactNode
  className?: string
}

export function Panel({ title, note, id, children, className }: PanelProps) {
  return (
    <section
      id={id}
      className={cn("min-w-0 scroll-mt-24 surface p-4.5 sm:p-6", className)}
    >
      {title ? (
        <header className="pb-3.5">
          <h2 className="text-[18px] leading-snug font-title">{title}</h2>
          {note ? (
            <p className="mt-0.5 text-[14.5px] text-muted-foreground">{note}</p>
          ) : null}
        </header>
      ) : null}
      {children}
    </section>
  )
}

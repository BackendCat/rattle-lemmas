import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

type SectionProps = {
  title: string
  note?: ReactNode
  id?: string
  children: ReactNode
  className?: string
}

// Heading on the given side of the axis, content on the wanted side.
export function Section({
  title,
  note,
  id,
  children,
  className,
}: SectionProps) {
  return (
    <section
      id={id}
      className={cn("axis-grid scroll-mt-8 gap-y-4 max-lg:block", className)}
    >
      <header className="axis-given max-lg:pb-4">
        <h2 className="text-[22px] leading-tight font-title">{title}</h2>
        {note ? <div className="mt-2 text-muted-foreground">{note}</div> : null}
      </header>
      <div className="axis-wanted">{children}</div>
    </section>
  )
}

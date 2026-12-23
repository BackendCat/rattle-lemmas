import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

interface PanelProps {
  title?: string
  icon?: LucideIcon
  note?: ReactNode
  id?: string
  children: ReactNode
  className?: string
}

export function Panel({
  title,
  icon: Icon,
  note,
  id,
  children,
  className,
}: PanelProps) {
  return (
    <section
      id={id}
      className={cn("min-w-0 scroll-mt-24 surface p-4.5 sm:p-6", className)}
    >
      {title ? (
        <header className="pb-3.5">
          <h2 className="flex items-center gap-2.5 text-[18px] leading-snug font-title">
            {Icon ? (
              <Icon aria-hidden className="size-5 shrink-0 text-brand-text" />
            ) : null}
            {title}
          </h2>
          {note ? (
            <p className="mt-0.5 text-[14.5px] text-muted-foreground">{note}</p>
          ) : null}
        </header>
      ) : null}
      {children}
    </section>
  )
}

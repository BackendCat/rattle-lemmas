import { ChevronRightIcon } from "lucide-react"
import type { ReactNode } from "react"

type DisclosureProps = {
  summary: string
  children: ReactNode
}

export function Disclosure({ summary, children }: DisclosureProps) {
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-2 py-2 font-semibold">
        <ChevronRightIcon
          aria-hidden
          className="size-4 text-muted-foreground transition-transform group-open:rotate-90"
        />
        {summary}
      </summary>
      <div className="flex flex-col gap-3 pt-1 pb-5 pl-6 text-muted-foreground">
        {children}
      </div>
    </details>
  )
}

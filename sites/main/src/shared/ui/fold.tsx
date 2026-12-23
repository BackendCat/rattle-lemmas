import { ChevronDownIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

interface FoldProps {
  label: string
  children: ReactNode
}

// Holds something that is rarely long. What fits is simply shown; the rest
// waits under a blur, then scrolls in a window of limited height. Before the
// script runs the window already scrolls, so nothing is out of reach.
export function Fold({ label, children }: FoldProps) {
  const [overflows, setOverflows] = useState(false)
  const [open, setOpen] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!frame.current || !content.current) return
    const observer = new ResizeObserver(() => {
      if (!frame.current || !content.current) return
      setOverflows(
        content.current.offsetHeight > frame.current.clientHeight + 1
      )
    })
    observer.observe(frame.current)
    observer.observe(content.current)
    return () => observer.disconnect()
  }, [])

  function handleOpen() {
    setOpen(true)
    frame.current?.focus()
  }

  const closed = overflows && !open
  return (
    <div className="relative">
      <div
        ref={frame}
        tabIndex={overflows ? 0 : undefined}
        className={cn(
          "[scrollbar-width:thin] [scrollbar-color:var(--raised-2)_transparent] rounded-lg",
          open ? "max-h-[min(36rem,70svh)]" : "max-h-88",
          closed ? "overflow-hidden" : "overflow-y-auto"
        )}
      >
        <div ref={content} className={cn(open && overflows && "pr-3")}>
          {children}
        </div>
      </div>
      {closed ? (
        <button
          type="button"
          onClick={handleOpen}
          className="group absolute inset-x-0 bottom-0 flex h-32 cursor-pointer items-end justify-center pb-3 text-[14.5px] font-medium"
        >
          <span
            aria-hidden
            className="absolute inset-0 bg-linear-to-b from-transparent to-card to-85% [mask-image:linear-gradient(to_bottom,transparent,black_55%)] backdrop-blur-[5px]"
          />
          <span className="relative flex items-center gap-1.5 group-hover:text-brand-text">
            {label}
            <ChevronDownIcon aria-hidden className="size-4" />
          </span>
        </button>
      ) : null}
    </div>
  )
}

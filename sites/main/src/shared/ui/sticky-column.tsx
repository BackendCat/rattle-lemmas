import { useEffect, useRef } from "react"
import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

const EDGE_PX = 16

interface StickyColumnProps {
  children: ReactNode
  className?: string
}

// A side column that stays in place while the main one scrolls. One taller
// than the window first scrolls to its end, so nothing in it is out of reach
// and it never gets a scrollbar of its own.
export function StickyColumn({ children, className }: StickyColumnProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const column = ref.current
    if (!column) return
    function place() {
      if (!column) return
      const toEnd = window.innerHeight - column.offsetHeight - EDGE_PX
      column.style.top = `${Math.min(EDGE_PX, toEnd)}px`
    }
    const observer = new ResizeObserver(place)
    observer.observe(column)
    window.addEventListener("resize", place)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", place)
    }
  }, [])

  return (
    <div ref={ref} className={cn("top-4 min-w-0 lg:sticky", className)}>
      {children}
    </div>
  )
}

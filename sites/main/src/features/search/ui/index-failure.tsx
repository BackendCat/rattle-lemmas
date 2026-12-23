import { retryIndex } from "@site/shared/search"
import { Link } from "@tanstack/react-router"
import { RotateCwIcon } from "lucide-react"

import { LINK_BUTTON } from "@/shared/ui/pill"

interface IndexFailureProps {
  message: string | undefined
}

export function IndexFailure({ message }: IndexFailureProps) {
  return (
    <div role="alert" className="flex flex-col gap-4 surface p-6">
      <div>
        <p className="text-[20px] font-title">The lemma index did not load.</p>
        <p className="mt-1 text-soft-foreground">{message}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={LINK_BUTTON} onClick={retryIndex}>
          <RotateCwIcon aria-hidden className="size-4" />
          Try again
        </button>
        <Link to="/agents/" className={LINK_BUTTON}>
          Other ways to search
        </Link>
      </div>
      <p className="text-muted-foreground">
        In a terminal: <code>npx -y rattle-lemmas find</code>
      </p>
    </div>
  )
}

import { useHydrated } from "@site/shared/react"
import { Link } from "@tanstack/react-router"

type NotFoundPageProps = {
  requested?: string | undefined
}

export function NotFoundPage({ requested }: NotFoundPageProps) {
  const hydrated = useHydrated()
  return (
    <div className="axis-grid pt-10 lg:pt-20">
      <span
        aria-hidden
        className="absolute top-10 bottom-0 left-(--given) w-1 rounded-full bg-brand lg:top-20"
      />
      <div className="axis-wanted">
        <h1 className="text-[34px] leading-[1.05] font-title lg:text-[44px]">
          Page not found
        </h1>
        <code className="mt-3 block min-h-7 text-[17px] lg:text-[20px]">
          {hydrated ? requested : null}
        </code>
        <p className="mt-3 text-[17px] text-muted-foreground">
          A lemma's ID can change with the Rattle revision.
        </p>
        <div className="mt-3 flex gap-6 text-[17px] font-semibold">
          <Link to="/" search={{}} className="prose-link">
            Search instead
          </Link>
          <Link to="/browse/" className="prose-link">
            Browse
          </Link>
        </div>
      </div>
    </div>
  )
}

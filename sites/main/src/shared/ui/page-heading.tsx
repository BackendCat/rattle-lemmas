import type { ReactNode } from "react"

interface PageHeadingProps {
  title: ReactNode
  tile?: ReactNode
  crumbs?: ReactNode
  children?: ReactNode
}

export function PageHeading({
  title,
  tile,
  crumbs,
  children,
}: PageHeadingProps) {
  return (
    <header className="pt-5 pb-8 lg:pb-10">
      {crumbs ? (
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap gap-x-2 text-[14px] text-muted-foreground [&_a]:text-soft-foreground [&_a:hover]:underline"
        >
          {crumbs}
        </nav>
      ) : null}
      <div className="flex flex-col gap-x-6 gap-y-4 pt-6 sm:flex-row">
        {tile}
        <div className="min-w-0">
          <h1 className="text-[30px] leading-[1.12] font-title text-balance [overflow-wrap:anywhere] lg:text-[40px]">
            {title}
          </h1>
          {children ? (
            <div className="mt-2.5 max-w-[46rem] text-[16.5px] text-soft-foreground">
              {children}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  )
}

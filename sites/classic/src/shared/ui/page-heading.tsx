import type { ReactNode } from "react"

type PageHeadingProps = {
  title: ReactNode
  given?: ReactNode
  children?: ReactNode
}

export function PageHeading({ title, given, children }: PageHeadingProps) {
  return (
    <header className="axis-grid pt-8 pb-10 max-lg:block lg:pt-14 lg:pb-14">
      <div className="axis-given text-muted-foreground max-lg:pb-2 lg:pt-3">
        {given}
      </div>
      <div className="axis-wanted">
        <h1 className="text-[34px] leading-[1.05] font-title [overflow-wrap:anywhere] lg:text-[44px]">
          {title}
        </h1>
        {children ? (
          <div className="mt-4 max-w-[44rem] text-[17px] text-muted-foreground">
            {children}
          </div>
        ) : null}
      </div>
    </header>
  )
}

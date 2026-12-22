type WaitingProps = {
  failure: string | undefined
}

// Holds the place of a page while the browser fetches its data.
export function Waiting({ failure }: WaitingProps) {
  return (
    <div className="axis-grid min-h-[60svh] pt-14">
      <p
        role={failure ? "alert" : "status"}
        className="axis-wanted text-[17px] text-muted-foreground"
      >
        {failure ?? "Loading..."}
        <noscript>
          {" "}
          This page needs JavaScript. The main design does not:{" "}
          <a className="prose-link" href="/browse/">
            open its catalog
          </a>
          .
        </noscript>
      </p>
    </div>
  )
}

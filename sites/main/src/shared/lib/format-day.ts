// One time zone, so the prerendered page and the browser write the same day.
const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

export function formatDay(isoTime: string) {
  return DAY.format(new Date(isoTime))
}

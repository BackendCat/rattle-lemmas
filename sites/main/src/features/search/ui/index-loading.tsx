interface IndexLoadingProps {
  bytes: number
}

export function IndexLoading({ bytes }: IndexLoadingProps) {
  return `Loading the index, ${(bytes / 1e6).toFixed(1)} MB. This takes a few seconds, once.`
}

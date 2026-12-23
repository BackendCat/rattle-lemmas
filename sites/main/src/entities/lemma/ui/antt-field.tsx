import type { ComponentProps } from "react"

import { CopyField } from "@/shared/ui/copy-field"

import { AnttCode } from "./antt-code"

type AnttFieldProps = Omit<ComponentProps<typeof CopyField>, "code" | "prompt">

// A copy field whose text is AnTT.
export function AnttField(props: AnttFieldProps) {
  return <CopyField {...props} code={<AnttCode text={props.text} />} />
}

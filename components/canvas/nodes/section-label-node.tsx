"use client"

import type { NodeProps } from "@xyflow/react"
import { memo } from "react"

import type { SectionLabelNodeData } from "@/lib/canvas/build-graph"

/** Quiet, non-interactive caption that titles a section inside a step group. */
export const SectionLabelNode = memo(function SectionLabelNode({
  data,
}: NodeProps) {
  const { meta, title } = data as SectionLabelNodeData

  return (
    <div className="flex h-full items-baseline gap-1.5 px-1.5 text-xs">
      <span className="font-medium text-foreground">{title}</span>
      <span className="text-muted-foreground tabular-nums">· {meta}</span>
    </div>
  )
})

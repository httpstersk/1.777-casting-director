"use client"

import { useAtom } from "jotai"
import { memo } from "react"

import { SegmentedControl } from "@/components/ui/segmented-control"
import { imageModelAtom } from "@/lib/atoms"
import { IMAGE_MODEL_OPTIONS } from "@/lib/pipeline/constants"

const IMAGE_MODEL_SEGMENT_OPTIONS = IMAGE_MODEL_OPTIONS.map((option) => ({
  label: option.label,
  title: `${option.longLabel} (fal: ${option.endpointId})`,
  value: option.id,
}))

/**
 * Top-bar segmented switch for the global fal.ai image edit model applied to
 * casting portraits, character sheets, and 3D previz character front renders.
 */
export const ImageModelSwitch = memo(function ImageModelSwitch() {
  const [imageModel, setImageModel] = useAtom(imageModelAtom)

  return (
    <SegmentedControl
      aria-label="AI image model"
      onValueChange={setImageModel}
      options={IMAGE_MODEL_SEGMENT_OPTIONS}
      value={imageModel}
    />
  )
})

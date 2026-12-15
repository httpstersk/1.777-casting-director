"use client"

import { useAtom } from "jotai"
import { memo } from "react"

import { SegmentedControl } from "@/components/ui/segmented-control"
import { videoModelAtom } from "@/lib/atoms"
import { VIDEO_MODEL_OPTIONS } from "@/lib/pipeline/constants"

const VIDEO_MODEL_SEGMENT_OPTIONS = VIDEO_MODEL_OPTIONS.map((option) => ({
  label: option.label,
  title: `${option.longLabel} (fal: ${option.endpointId})`,
  value: option.id,
}))

/**
 * Top-bar segmented switch for the global fal.ai video model applied to
 * Step 07 multi-camera bursts and Step 10 Epic Director renders.
 */
export const VideoModelSwitch = memo(function VideoModelSwitch() {
  const [videoModel, setVideoModel] = useAtom(videoModelAtom)

  return (
    <SegmentedControl
      aria-label="AI video model"
      onValueChange={setVideoModel}
      options={VIDEO_MODEL_SEGMENT_OPTIONS}
      value={videoModel}
    />
  )
})

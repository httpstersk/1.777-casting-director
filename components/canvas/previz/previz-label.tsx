"use client"

import { useEffect, useMemo } from "react"
import { CanvasTexture, SRGBColorSpace } from "three"

interface PrevizLabelProps {
  /** World height of the label in metres. */
  size: number
  text: string
  /** Height above the floor, in metres. */
  y: number
  /** Excludes the label from the blocking frame. */
  hideInSnapshot?: boolean
}

const FONT_PX = 56
const PADDING_PX = 18

function drawLabel(text: string): { aspect: number; texture: CanvasTexture } {
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d")!
  const font = `600 ${FONT_PX}px system-ui, sans-serif`
  context.font = font
  const width = Math.ceil(context.measureText(text).width) + PADDING_PX * 2
  const height = FONT_PX + PADDING_PX * 2
  canvas.width = width
  canvas.height = height

  context.font = font
  context.fillStyle = "rgba(10, 10, 12, 0.72)"
  context.beginPath()
  context.roundRect(0, 0, width, height, height / 2)
  context.fill()
  context.fillStyle = "#f4f4f5"
  context.textBaseline = "middle"
  context.fillText(text, PADDING_PX, height / 2 + 2)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return { aspect: width / height, texture }
}

/** A name tag that always faces the camera, drawn into a canvas texture. */
export function PrevizLabel({
  hideInSnapshot = false,
  size,
  text,
  y,
}: PrevizLabelProps) {
  const { aspect, texture } = useMemo(() => drawLabel(text), [text])

  useEffect(() => () => texture.dispose(), [texture])

  return (
    <sprite
      position={[0, y, 0]}
      renderOrder={10}
      scale={[size * aspect, size, 1]}
      userData={{ hideInSnapshot }}
    >
      <spriteMaterial depthTest={false} map={texture} toneMapped={false} transparent />
    </sprite>
  )
}

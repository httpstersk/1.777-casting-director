import {
  PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three"

import {
  PREVIZ_SNAPSHOT_HEIGHT,
  PREVIZ_SNAPSHOT_WIDTH,
} from "@/lib/pipeline/constants"
import type { PrevizCamera } from "@/lib/pipeline/types"

const JPEG_QUALITY = 0.88

/**
 * Three.js ignores `target.texture.colorSpace` on non-XR `WebGLRenderTarget`s
 * and renders linear RGB. Convert linear bytes to sRGB during the row flip so
 * blocking frames match the viewport instead of darkening midtones.
 */
const LINEAR_TO_SRGB_LUT = Uint8Array.from({ length: 256 }, (_, value) => {
  const c = value / 255
  const srgb =
    c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
  return Math.max(0, Math.min(255, Math.round(srgb * 255)))
})

/**
 * Renders `scene` from `camera` into an offscreen target and returns a JPEG
 * data URI. Objects flagged `userData.hideInSnapshot` (grid, selection outline,
 * transform gizmo, camera rig, labels) are hidden for the render only.
 */
export function renderPrevizSnapshot(
  gl: WebGLRenderer,
  scene: Scene,
  camera: PrevizCamera
): Promise<string | null> {
  const width = PREVIZ_SNAPSHOT_WIDTH
  const height = PREVIZ_SNAPSHOT_HEIGHT

  const snapshotCamera = new PerspectiveCamera(
    camera.fov,
    width / height,
    0.05,
    1000
  )
  snapshotCamera.position.set(
    camera.position.x,
    camera.position.y,
    camera.position.z
  )
  snapshotCamera.lookAt(camera.target.x, camera.target.y, camera.target.z)
  snapshotCamera.updateMatrixWorld()

  const target = new WebGLRenderTarget(width, height, { samples: 4 })

  const hidden: { visible: boolean; object: { visible: boolean } }[] = []
  scene.traverse((object) => {
    if (
      object.userData.hideInSnapshot ||
      (object as { isTransformControls?: boolean }).isTransformControls
    ) {
      hidden.push({ object, visible: object.visible })
      object.visible = false
    }
  })

  const previousTarget = gl.getRenderTarget()
  try {
    gl.setRenderTarget(target)
    gl.render(scene, snapshotCamera)

    const pixels = new Uint8Array(width * height * 4)
    gl.readRenderTargetPixels(target, 0, 0, width, height, pixels)

    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (!context) return Promise.resolve(null)

    // Pixels come back bottom row first in linear RGB; flip vertically and encode to sRGB.
    const image = context.createImageData(width, height)
    const dst = image.data
    const rowBytes = width * 4
    for (let row = 0; row < height; row += 1) {
      const srcOffset = (height - 1 - row) * rowBytes
      const dstOffset = row * rowBytes
      for (let i = 0; i < rowBytes; i += 4) {
        dst[dstOffset + i] = LINEAR_TO_SRGB_LUT[pixels[srcOffset + i]!]!
        dst[dstOffset + i + 1] = LINEAR_TO_SRGB_LUT[pixels[srcOffset + i + 1]!]!
        dst[dstOffset + i + 2] = LINEAR_TO_SRGB_LUT[pixels[srcOffset + i + 2]!]!
        dst[dstOffset + i + 3] = pixels[srcOffset + i + 3]!
      }
    }
    context.putImageData(image, 0, 0)
    return Promise.resolve(canvas.toDataURL("image/jpeg", JPEG_QUALITY))
  } finally {
    gl.setRenderTarget(previousTarget)
    for (const { object, visible } of hidden) object.visible = visible
    target.dispose()
  }
}

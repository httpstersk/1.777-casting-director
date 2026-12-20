import {
  PerspectiveCamera,
  type Scene,
  SRGBColorSpace,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three"

import {
  PREVIZ_SNAPSHOT_HEIGHT,
  PREVIZ_SNAPSHOT_WIDTH,
} from "@/lib/pipeline/constants"
import type { PrevizCamera } from "@/lib/pipeline/types"

const JPEG_QUALITY = 0.88

function canvasToDataUri(canvas: HTMLCanvasElement): Promise<string | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          resolve(null)
          return
        }
        const reader = new FileReader()
        reader.onload = () =>
          resolve(typeof reader.result === "string" ? reader.result : null)
        reader.onerror = () => resolve(null)
        reader.readAsDataURL(blob)
      },
      "image/jpeg",
      JPEG_QUALITY
    )
  })
}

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
  target.texture.colorSpace = SRGBColorSpace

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

    // Pixels come back bottom row first.
    const image = context.createImageData(width, height)
    const rowBytes = width * 4
    for (let row = 0; row < height; row += 1) {
      image.data.set(
        pixels.subarray(
          (height - 1 - row) * rowBytes,
          (height - row) * rowBytes
        ),
        row * rowBytes
      )
    }
    context.putImageData(image, 0, 0)
    return canvasToDataUri(canvas)
  } finally {
    gl.setRenderTarget(previousTarget)
    for (const { object, visible } of hidden) object.visible = visible
    target.dispose()
  }
}

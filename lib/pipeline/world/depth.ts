import { FloatType } from "three"
import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js"

/** A depth map as rows of floats, top row first. Non-finite or non-positive values mean no surface. */
export interface DepthMap {
  data: Float32Array
  height: number
  width: number
}

/**
 * Decodes the linear-depth EXR Atlas returns. The depth is in the red channel.
 * three's decoder hands rows back bottom-up, so they are flipped to match pixel
 * coordinates, where row 0 is the top of the image.
 */
export function decodeDepthExr(bytes: Uint8Array): DepthMap {
  const loader = new EXRLoader()
  loader.type = FloatType
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer
  const parsed = loader.parse(buffer)
  const { height, width } = parsed as { height: number; width: number }
  const source = parsed.data as Float32Array
  const stride = Math.round(source.length / (width * height))

  const data = new Float32Array(width * height)
  for (let y = 0; y < height; y += 1) {
    const sourceRow = (height - 1 - y) * width
    for (let x = 0; x < width; x += 1) {
      data[y * width + x] = source[(sourceRow + x) * stride] ?? Number.NaN
    }
  }
  return { data, height, width }
}

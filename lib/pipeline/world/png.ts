import { deflateSync, crc32 } from "node:zlib"

const SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

/** Encodes a grayscale PNG from 8-bit (`Uint8Array`) or 16-bit (`Uint16Array`) rows, top row first. */
export function encodeGrayscalePng(
  pixels: Uint8Array | Uint16Array,
  width: number,
  height: number
): Uint8Array {
  const is16 = pixels instanceof Uint16Array
  const bytesPerPixel = is16 ? 2 : 1
  const rowBytes = width * bytesPerPixel
  const raw = new Uint8Array((rowBytes + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (rowBytes + 1)
    raw[rowStart] = 0
    for (let x = 0; x < width; x += 1) {
      const value = pixels[y * width + x] as number
      if (is16) {
        raw[rowStart + 1 + x * 2] = value >> 8
        raw[rowStart + 2 + x * 2] = value & 0xff
      } else {
        raw[rowStart + 1 + x] = value
      }
    }
  }

  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  header[8] = is16 ? 16 : 8
  header[9] = 0

  const parts = [
    SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array(0)),
  ]
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

/** A set of planar depth maps encoded the way `atlasChisel` reads them. */
export interface EncodedDepthSet {
  frames: Array<{ logDepth: Uint8Array; mask: Uint8Array }>
  zMax: number
  zMin: number
}

/**
 * Encodes planar depth maps (0 or non-finite means no surface) as inverted
 * log-depth PNGs sharing one `zMin`/`zMax`, plus an 8-bit keep mask that is
 * white where the frame has depth and black where Chisel should invent it.
 */
export function encodeDepthSet(
  maps: Array<{ data: Float32Array; height: number; width: number }>
): EncodedDepthSet {
  let zMin = Number.POSITIVE_INFINITY
  let zMax = 0
  for (const map of maps) {
    for (const z of map.data) {
      if (!Number.isFinite(z) || z <= 0) continue
      if (z < zMin) zMin = z
      if (z > zMax) zMax = z
    }
  }
  if (!Number.isFinite(zMin) || zMax <= 0) {
    throw new Error("The depth maps hold no surface.")
  }
  if (zMax <= zMin * 1.01) zMax = zMin * 1.01
  const span = Math.log(zMax / zMin)

  const frames = maps.map(({ data, height, width }) => {
    const log = new Uint16Array(width * height)
    const mask = new Uint8Array(width * height)
    for (let i = 0; i < data.length; i += 1) {
      const z = data[i] as number
      if (!Number.isFinite(z) || z <= 0) continue
      const p = Math.round(65535 * (1 - Math.log(z / zMin) / span))
      log[i] = Math.min(65535, Math.max(1, p))
      mask[i] = 255
    }
    return {
      logDepth: encodeGrayscalePng(log, width, height),
      mask: encodeGrayscalePng(mask, width, height),
    }
  })
  return { frames, zMax, zMin }
}

import type {
  ImageAspectRatio,
  ImageOutputFormat,
  ImageResolutionTier,
} from "../constants"

/** Neutral description of one reference-guided image generation. */
export interface ProviderImageRequest {
  aspectRatio: ImageAspectRatio
  height: number
  images: readonly string[]
  outputFormat?: ImageOutputFormat
  prompt: string
  quality?: string
  resolution: ImageResolutionTier
  width: number
}

type Input = Record<string, unknown>

/** Neutral description of one Seed Audio 1.5 voice design request. */
export interface ProviderAudioRequest {
  outputFormat?: "mp3" | "wav"
  prompt: string
  sampleRate?: number
}

/** Neutral description of one image-to-3D previz mesh build. */
export interface ProviderMeshRequest {
  enablePbr: boolean
  faceCount: number
  inputImage: string
}

/** Scales `(width, height)` proportionally to stay within `maxPixels` when needed. */
export function fitPixelBudget(
  width: number,
  height: number,
  maxPixels: number
): { height: number; width: number } {
  if (width * height <= maxPixels) return { height, width }
  const scale = Math.sqrt(maxPixels / (width * height))
  return {
    height: Math.max(1, Math.floor(height * scale)),
    width: Math.max(1, Math.floor(width * scale)),
  }
}

/** Default fal-shaped Seed Audio 1.5 payload used by providers that mirror fal's schema. */
export function buildDefaultSeedAudioInput(request: ProviderAudioRequest): Input {
  return {
    ...maybe("output_format", request.outputFormat),
    prompt: request.prompt,
    ...maybe("sample_rate", request.sampleRate),
  }
}

/** Seedream `size` tiers, picked from the longest requested side. */
export function seedreamSize(width: number, height: number): "1.5K" | "1K" | "2K" {
  const longest = Math.max(width, height)
  if (longest >= 1800) return "2K"
  if (longest >= 1400) return "1.5K"
  return "1K"
}

/** Neutral description of one video render, expressed with fal's field names. */
export interface ProviderVideoRequest {
  /** Provider options in the shape `buildFalVideoProviderOptions` produces. */
  options: Record<string, boolean | number | string | string[]>
  /** Prompt with `@Image1` style reference tags. */
  prompt: string
}

export function asList(value: unknown): string[] {
  return Array.isArray(value) ? (value as string[]) : []
}

export function maybe<T>(key: string, value: T | undefined): Input {
  return value === undefined ? {} : { [key]: value }
}

export function numberOf(value: unknown): number | undefined {
  if (typeof value === "number") return value
  if (typeof value === "string" && value.trim() && !Number.isNaN(Number(value))) {
    return Number(value)
  }
  return undefined
}

/** The fal-shaped video options every provider builder reads, with the fal aliases folded together. */
export interface VideoOptions {
  aspectRatio: unknown
  audioToggle: unknown
  audios: string[]
  duration: number | undefined
  images: string[]
  resolution: unknown
  startImage: string | undefined
  videos: string[]
}

export function readVideoOptions(request: ProviderVideoRequest): VideoOptions {
  const { options } = request
  return {
    aspectRatio: options.aspect_ratio,
    audioToggle: options.generate_audio ?? options.audio,
    audios: asList(options.audio_urls ?? options.reference_audio_urls),
    duration: numberOf(options.duration),
    images: asList(options.image_urls ?? options.reference_image_urls),
    resolution: options.resolution,
    startImage:
      typeof options.start_image_url === "string"
        ? options.start_image_url
        : undefined,
    videos: asList(options.video_urls ?? options.reference_video_urls),
  }
}

async function mapMediaValue(
  value: unknown,
  map: (value: string) => Promise<string>
): Promise<unknown> {
  if (typeof value === "string") {
    return value.startsWith("data:") ? map(value) : value
  }
  if (Array.isArray(value)) {
    return Promise.all(value.map((item) => mapMediaValue(item, map)))
  }
  if (
    value &&
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const entries = await Promise.all(
      Object.entries(value).map(
        async ([key, nested]) => [key, await mapMediaValue(nested, map)] as const
      )
    )
    return Object.fromEntries(entries)
  }
  return value
}

/**
 * Returns a copy of `input` with `map` applied recursively to every `data:` URI
 * string (including nested objects and arrays), so inputs can be hosted before submitting.
 */
export async function mapMediaInputs(
  input: Input,
  map: (value: string) => Promise<string>
): Promise<Input> {
  return (await mapMediaValue(input, map)) as Input
}

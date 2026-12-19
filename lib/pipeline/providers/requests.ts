import type {
  ImageAspectRatio,
  ImageModelId,
  ImageOutputFormat,
  ImageResolutionTier,
  VideoModelId,
} from "../constants"
import type { MediaProviderId } from "./provider-ids"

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
type NonFal = Exclude<MediaProviderId, "fal">

/** Pika's Seedream `size` tiers, picked from the longest requested side. */
function seedreamSize(width: number, height: number): "1.5K" | "1K" | "2K" {
  const longest = Math.max(width, height)
  if (longest >= 1800) return "2K"
  if (longest >= 1400) return "1.5K"
  return "1K"
}

/**
 * Builds the request body for an image model on Replicate or Pika API.
 * Pure, so the per-model field names can be checked without any network.
 */
export function buildProviderImageInput(
  provider: NonFal,
  model: ImageModelId,
  request: ProviderImageRequest
): Input {
  const { aspectRatio, images, outputFormat, prompt, resolution } = request
  const format = outputFormat ? { output_format: outputFormat } : {}

  if (provider === "replicate") {
    if (model === "sunburst") {
      return {
        aspect_ratio: aspectRatio,
        input_images: images,
        prompt,
        ...(request.quality ? { quality: request.quality } : {}),
      }
    }
    return {
      aspect_ratio: aspectRatio,
      image_input: images,
      prompt,
      resolution,
      ...format,
    }
  }

  switch (model) {
    case "seedream":
      return {
        aspect_ratio: aspectRatio,
        image_urls: images,
        prompt,
        size: seedreamSize(request.width, request.height),
        ...format,
      }
    case "sunburst":
      return {
        aspect_ratio: aspectRatio,
        image_urls: images,
        prompt,
        resolution,
        ...(request.quality ? { quality: request.quality } : {}),
      }
    default:
      return {
        aspect_ratio: aspectRatio,
        image_urls: images,
        prompt,
        resolution,
        ...format,
      }
  }
}

/** Neutral description of one video render, expressed with fal's field names. */
export interface ProviderVideoRequest {
  /** Provider options in the shape `buildFalVideoProviderOptions` produces. */
  options: Record<string, boolean | number | string | string[]>
  /** Prompt with `@Image1` style reference tags. */
  prompt: string
}

function asList(value: unknown): string[] {
  return Array.isArray(value) ? (value as string[]) : []
}

function maybe<T>(key: string, value: T | undefined): Input {
  return value === undefined ? {} : { [key]: value }
}

function numberOf(value: unknown): number | undefined {
  if (typeof value === "number") return value
  if (typeof value === "string" && value.trim() && !Number.isNaN(Number(value))) {
    return Number(value)
  }
  return undefined
}

/** Replicate's Seedance tags references as `[Image1]` rather than `@Image1`. */
export function toBracketTags(prompt: string): string {
  return prompt.replace(/@(Image|Video|Audio)(\d+)/g, "[$1$2]")
}

/**
 * Builds the request body for a video model on Replicate or Pika API from the
 * same neutral options the fal path uses.
 */
export function buildProviderVideoInput(
  provider: NonFal,
  model: VideoModelId,
  request: ProviderVideoRequest
): Input {
  const { options } = request
  const aspectRatio = options.aspect_ratio
  const duration = numberOf(options.duration)
  const resolution = options.resolution
  const audioToggle = options.generate_audio ?? options.audio
  const images = asList(options.image_urls ?? options.reference_image_urls)
  const audios = asList(options.audio_urls ?? options.reference_audio_urls)
  const videos = asList(options.video_urls ?? options.reference_video_urls)
  const startImage =
    typeof options.start_image_url === "string"
      ? options.start_image_url
      : undefined

  if (provider === "replicate") {
    switch (model) {
      case "seedance-2.6":
        return {
          prompt: toBracketTags(request.prompt),
          ...maybe("duration", duration),
          resolution,
          ...maybe("aspect_ratio", aspectRatio),
          ...maybe("generate_audio", audioToggle),
          ...(images.length ? { reference_images: images } : {}),
          ...(videos.length ? { reference_videos: videos } : {}),
          ...(audios.length ? { reference_audios: audios } : {}),
        }
      case "happy-wan":
        return {
          prompt: request.prompt,
          ...maybe("duration", duration),
          resolution,
          ...maybe("aspect_ratio", aspectRatio),
          ...maybe("generate_audio", audioToggle),
          ...(images.length ? { reference_images: images } : {}),
          ...(videos.length ? { reference_videos: videos } : {}),
          ...(audios.length ? { reference_audios: audios } : {}),
        }
      default:
        return {
          prompt: request.prompt,
          ...maybe("duration", duration),
          resolution,
          ...maybe("start_image", startImage ?? images[0]),
        }
    }
  }

  switch (model) {
    case "seedance-2.6":
      return {
        prompt: request.prompt,
        ...maybe("duration", duration),
        resolution,
        ...maybe("generate_audio", audioToggle),
        ...maybe("ratio", aspectRatio),
        ...(images.length ? { image_urls: images } : {}),
        ...(videos.length ? { video_urls: videos } : {}),
        ...(audios.length ? { audio_urls: audios } : {}),
      }
    case "happy-wan":
      return {
        prompt: request.prompt,
        resolution:
          typeof resolution === "string" ? resolution.replace(/p$/, "") : resolution,
        ...maybe("audio", audioToggle),
        ...maybe("ratio", aspectRatio),
        ...maybe("duration", duration),
        ...(images.length ? { reference_image_urls: images } : {}),
        ...(videos.length ? { reference_video_urls: videos } : {}),
        ...(audios.length ? { reference_audio_urls: audios } : {}),
      }
    case "muse-video-2":
      return {
        prompt: request.prompt,
        ...maybe("duration", duration),
        ...maybe("aspect_ratio", aspectRatio),
        resolution,
        ...(images.length ? { image_urls: images } : {}),
        ...(audios.length ? { audio_urls: audios } : {}),
      }
    default:
      return {
        prompt: request.prompt,
        ...maybe("image_url", startImage ?? images[0]),
        ...maybe("duration", duration),
        resolution,
      }
  }
}

/** Returns a copy of `input` with `map` applied to every `data:` URI string, so inputs can be hosted before submitting. */
export async function mapMediaInputs(
  input: Input,
  map: (value: string) => Promise<string>
): Promise<Input> {
  const entries = await Promise.all(
    Object.entries(input).map(async ([key, value]) => {
      if (typeof value === "string" && value.startsWith("data:")) {
        return [key, await map(value)] as const
      }
      if (Array.isArray(value)) {
        return [
          key,
          await Promise.all(
            value.map((item) =>
              typeof item === "string" && item.startsWith("data:")
                ? map(item)
                : Promise.resolve(item)
            )
          ),
        ] as const
      }
      return [key, value] as const
    })
  )
  return Object.fromEntries(entries)
}

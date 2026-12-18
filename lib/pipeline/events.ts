import type {
  BurstVideoInputItem,
  BurstVideoResultItem,
  DirectorRevisionVideo,
  DirectorVideoInputItem,
  DirectorVideoResultItem,
  FaceVariantInputItem,
  FaceVariantResultItem,
  VideoSheetInputItem,
  VideoSheetResultItem,
  VoiceDesignOption,
  VoiceDesignOptionInput,
} from "./types"

/** Events shared by every NDJSON pipeline stream. */
export type PipelineCommonEvent =
  | {
      /** Terminal event signalling that the run finished successfully. */
      type: "done"
    }
  | {
      /** Human-readable failure reason. */
      message: string
      /** Terminal event signalling that the run failed. */
      type: "error"
    }
  | {
      /** Keep-alive heartbeat emitted while the agent is thinking. */
      type: "ping"
    }
  | {
      /** Human-readable progress message. */
      message: string
      /** Non-terminal progress update. */
      type: "status"
    }

/** NDJSON events streamed by `POST /api/casting-variants`. */
export type CastingStreamEvent =
  | PipelineCommonEvent
  | {
      coherenceNote: string
      identityAnchor: string
      lightLock: string
      referenceRead: string
      /** Emitted once the agent submits its 10 variant specs (before images exist). */
      type: "casting.plan"
      variants: FaceVariantInputItem[]
    }
  | {
      /** Emitted as soon as a single portrait finishes or fails. */
      type: "casting.variant"
      variant: FaceVariantResultItem
    }

/** NDJSON events streamed by `POST /api/burst-videos`. */
export type BurstStreamEvent =
  | PipelineCommonEvent
  | {
      bursts: BurstVideoInputItem[]
      /** Emitted once the agent submits its burst specs (before videos exist). */
      type: "burst.plan"
    }
  | {
      /** Emitted as soon as a single burst clip finishes or fails. */
      burst: BurstVideoResultItem
      type: "burst.video"
    }

/** NDJSON events streamed by `POST /api/director-videos`. */
export type DirectorStreamEvent =
  | PipelineCommonEvent
  | {
      /** Emitted once the agent submits its 2 video specs (before videos exist). */
      type: "director.plan"
      videos: DirectorVideoInputItem[]
    }
  | {
      /** Emitted as soon as a single draft finishes or fails. */
      type: "director.video"
      video: DirectorVideoResultItem
    }

/** NDJSON events streamed by `POST /api/director-chat`. */
export type DirectorChatStreamEvent =
  | PipelineCommonEvent
  | {
      /** Next piece of the director's reply text. */
      text: string
      type: "chat.delta"
    }
  | {
      /** Emitted when the director proposes a revision for the user to approve. */
      proposal: {
        id: string
        summary: string
        videos: DirectorRevisionVideo[]
      }
      type: "chat.proposal"
    }

/** NDJSON events streamed by `POST /api/voice-design`. */
export type VoiceDesignStreamEvent =
  | PipelineCommonEvent
  | {
      characterRead: string
      options: VoiceDesignOptionInput[]
      /** Emitted once the Voice Designer submits its 3 persona options (before audio lands). */
      type: "voice.plan"
    }
  | {
      /** Emitted as soon as a single Seed Audio 1.5 audition clip finishes or fails. */
      option: VoiceDesignOption
      type: "voice.option"
    }

/** NDJSON events streamed by `POST /api/video-sheets`. */
export type VideoSheetStreamEvent =
  | PipelineCommonEvent
  | {
      /** Emitted once the Video Sheet Director writes the 10-second prompt (before rendering finishes). */
      plan: VideoSheetInputItem
      type: "videoSheet.plan"
    }
  | {
      /** Emitted when the Character Video Sheet finishes rendering or fails. */
      result: VideoSheetResultItem
      type: "videoSheet.result"
    }

/** Callback used by server-side tools to push events into the response stream. */
export type EmitEvent<TEvent> = (event: TEvent) => void

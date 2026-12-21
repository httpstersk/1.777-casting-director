import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import { runShotListPlannerAgent } from "@/lib/pipeline/agents"
import { shotListRequestSchema } from "@/lib/pipeline/schemas"

/** One vision pass plus a single tool call, so two minutes is plenty. */
export const maxDuration = 120

/** Run in the full Node.js runtime for filesystem skill loading. */
export const runtime = "nodejs"

/**
 * `POST /api/shot-list`
 *
 * Has the Shot List Planner agent draft 3 to 5 shots (action, dialogue,
 * camera/framing, duration) from the character sheets, the selected stills,
 * . Responds with `{ shotList }`.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    shotListRequestSchema,
    "Invalid shot list request payload."
  )
  if (parsed.response) return parsed.response
  if (
    parsed.data.slots &&
    parsed.data.slots.length !== parsed.data.frames.length
  ) {
    return NextResponse.json(
      { error: "Slot mode needs exactly one slot per frame." },
      { status: 400 }
    )
  }

  try {
    const shotList = await runShotListPlannerAgent({
      abortSignal: request.signal,
      agentProvider: parsed.data.agentProvider,
      characterSheets: parsed.data.characterSheets,
      durationSeconds: parsed.data.durationSeconds,
      frames: parsed.data.frames,
      slots: parsed.data.slots,
    })
    return NextResponse.json({ shotList })
  } catch (error) {
    return handleRouteError(error, "Shot list drafting failed.")
  }
}

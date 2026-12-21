import { NextResponse } from "next/server"

import { rejectUntrustedHostOrOrigin } from "@/lib/api/route-helpers"
import { type CodexHealthStatus, getCodexAppServerClient } from "@/lib/pipeline/codex-app-server"
import { type AgentProviderId, resolveAgentModelId, resolveCodexModelId, resolveDefaultAgentProvider } from "@/lib/pipeline/constants"

/** Run in the full Node.js runtime to probe the local `codex app-server` subprocess. */
export const runtime = "nodejs"

/** Payload returned by `GET /api/agent-provider`. */
export interface AgentProviderStatusResponse {
  codex: CodexHealthStatus & {
    configuredModel?: string
  }
  defaultProvider: AgentProviderId
  openai: {
    available: boolean
    model: string
  }
}

/**
 * `GET /api/agent-provider`
 *
 * Reports which studio agent backends are currently configured and ready on
 * this local machine (`openai` direct API key vs. local `codex app-server`),
 * without exposing tokens, emails, or filesystem paths.
 */
export async function GET(request: Request): Promise<Response> {
  const rejection = rejectUntrustedHostOrOrigin(request)
  if (rejection) return rejection

  const url = new URL(request.url)
  const forceRefresh = url.searchParams.get("refresh") === "1"
  const codexHealth = await getCodexAppServerClient().checkHealth({
    forceRefresh,
  })
  const configuredCodexModel = resolveCodexModelId()

  const payload: AgentProviderStatusResponse = {
    codex: {
      ...codexHealth,
      ...(configuredCodexModel
        ? { configuredModel: configuredCodexModel }
        : {}),
    },
    defaultProvider: resolveDefaultAgentProvider(),
    openai: {
      available: Boolean(process.env.OPENAI_API_KEY?.trim()),
      model: resolveAgentModelId(),
    },
  }

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  })
}

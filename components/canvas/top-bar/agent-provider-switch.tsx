"use client"

import { useQuery } from "@tanstack/react-query"
import { useAtom } from "jotai"
import { memo } from "react"

import { SegmentedControl } from "@/components/ui/segmented-control"
import {
  agentProviderQueryOptions,
  type AgentProviderStatus,
} from "@/lib/api/casting-api"
import { agentProviderAtom } from "@/lib/atoms"
import {
  AGENT_PROVIDER_OPTIONS,
  type AgentProviderId,
  DEFAULT_AGENT_PROVIDER,
} from "@/lib/pipeline/constants"

import { CodexLogo, OpenAILogo } from "./provider-logos"

function formatAgentProviderTooltip(
  id: AgentProviderId,
  fallback: string,
  status?: AgentProviderStatus
): string {
  if (!status) return fallback
  if (id === "openai") {
    return status.openai.available
      ? `OpenAI API (${status.openai.model})`
      : "OpenAI API (OPENAI_API_KEY not configured)"
  }

  if (status.codex.available) {
    const model = status.codex.configuredModel ?? status.codex.defaultModel
    const details = [status.codex.planType, model].filter(Boolean).join(" · ")
    return details
      ? `Local Codex App Server (${details})`
      : "Local Codex App Server (ready)"
  }

  return status.codex.reason
    ? `Local Codex unavailable: ${status.codex.reason}`
    : "Local Codex unavailable"
}

/**
 * Top-bar segmented switch between direct OpenAI API and the local Codex
 * App Server, with a quiet destructive status dot when the selected backend
 * is unavailable.
 */
export const AgentProviderSwitch = memo(function AgentProviderSwitch() {
  const [storedProvider, setStoredProvider] = useAtom(agentProviderAtom)
  const { data: status } = useQuery(agentProviderQueryOptions())

  const activeProvider: AgentProviderId =
    storedProvider ?? status?.defaultProvider ?? DEFAULT_AGENT_PROVIDER

  const activeUnavailable =
    status !== undefined &&
    (activeProvider === "codex"
      ? !status.codex.available
      : !status.openai.available)

  const unavailableMessage =
    activeProvider === "codex"
      ? (status?.codex.reason ?? "Local Codex unavailable")
      : "OPENAI_API_KEY is not configured"

  return (
    <div className="relative">
      <SegmentedControl
        aria-label="Studio agent provider"
        onValueChange={setStoredProvider}
        options={AGENT_PROVIDER_OPTIONS.map((option) => ({
          icon: option.id === "openai" ? <OpenAILogo /> : <CodexLogo />,
          label: option.label,
          title: formatAgentProviderTooltip(
            option.id,
            option.longLabel,
            status
          ),
          value: option.id,
        }))}
        value={activeProvider}
      />
      {activeUnavailable && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 right-1.5 size-1.5 rounded-full bg-destructive"
            title={unavailableMessage}
          />
          <span className="sr-only">({unavailableMessage})</span>
        </>
      )}
    </div>
  )
})

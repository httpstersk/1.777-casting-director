"use client"

import { useQuery } from "@tanstack/react-query"
import { useAtom } from "jotai"
import { memo } from "react"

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

import { HudPickerPopover, type HudPickerOption } from "./hud-picker-popover"
import { CodexLogo, OpenAILogo } from "./provider-logos"

function describeAgentProvider(
  id: AgentProviderId,
  fallback: string,
  status?: AgentProviderStatus
): {
  badge?: string
  badgeTone?: "destructive" | "quiet"
  description: string
  meta?: string
} {
  if (!status) {
    return { description: fallback }
  }

  if (id === "openai") {
    return status.openai.available
      ? {
          badge: "Ready",
          badgeTone: "quiet",
          description: "Direct OpenAI API using OPENAI_API_KEY.",
          meta: status.openai.model,
        }
      : {
          badge: "Not set",
          badgeTone: "destructive",
          description: "Set OPENAI_API_KEY in .env.local to enable.",
        }
  }

  if (status.codex.available) {
    const model = status.codex.configuredModel ?? status.codex.defaultModel
    return {
      badge: status.codex.planType ?? "Ready",
      badgeTone: "quiet",
      description: "Local Codex App Server via your ChatGPT subscription.",
      meta: model,
    }
  }

  return {
    badge: "Unavailable",
    badgeTone: "destructive",
    description:
      status.codex.reason ?? "Local Codex App Server is not available.",
  }
}

/**
 * Top-bar HUD picker for switching the studio agent backend between direct
 * OpenAI API and the local Codex App Server.
 */
export const AgentProviderSwitch = memo(function AgentProviderSwitch() {
  const [storedProvider, setStoredProvider] = useAtom(agentProviderAtom)
  const { data: status } = useQuery(agentProviderQueryOptions())

  const activeProvider: AgentProviderId =
    storedProvider ?? status?.defaultProvider ?? DEFAULT_AGENT_PROVIDER

  const activeOption =
    AGENT_PROVIDER_OPTIONS.find((option) => option.id === activeProvider) ??
    AGENT_PROVIDER_OPTIONS[0]

  const activeUnavailable =
    status !== undefined &&
    (activeProvider === "codex"
      ? !status.codex.available
      : !status.openai.available)

  const unavailableMessage =
    activeProvider === "codex"
      ? (status?.codex.reason ?? "Local Codex unavailable")
      : "OPENAI_API_KEY is not configured"

  const options: HudPickerOption<AgentProviderId>[] =
    AGENT_PROVIDER_OPTIONS.map((option) => {
      const details = describeAgentProvider(option.id, option.longLabel, status)
      return {
        badge: details.badge,
        badgeTone: details.badgeTone,
        description: details.description,
        icon: option.id === "openai" ? <OpenAILogo /> : <CodexLogo />,
        label: option.label,
        meta: details.meta,
        value: option.id,
      }
    })

  return (
    <HudPickerPopover
      activeLabel={activeOption.label}
      alertMessage={unavailableMessage}
      ariaLabel="Studio agent provider"
      categoryLabel="Agent"
      description="Powers casting, scene analysis, previz layout, shot planning, and director chat."
      hasAlert={activeUnavailable}
      icon={activeProvider === "openai" ? <OpenAILogo /> : <CodexLogo />}
      onValueChange={setStoredProvider}
      options={options}
      scopeBadge="All agents"
      title="Agent provider"
      triggerTitle={
        activeUnavailable
          ? `Agent: ${activeOption.label} (${unavailableMessage})`
          : `Agent: ${activeOption.longLabel}`
      }
      value={activeProvider}
    />
  )
})

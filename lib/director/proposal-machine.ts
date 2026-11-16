import type {
  DirectorChatMessage,
  DirectorProposalState,
  DirectorRevisionVideo,
} from "@/lib/pipeline/types"

type Proposal = NonNullable<DirectorChatMessage["proposal"]>

/** Every proposal state, in the order a proposal normally moves through them. */
export const PROPOSAL_STATES = [
  "pending",
  "rendering",
  "rendered",
  "dismissed",
] as const satisfies readonly DirectorProposalState[]

/** Which state a proposal may move to next. `rendered` and `dismissed` are final. */
export const PROPOSAL_TRANSITIONS = {
  dismissed: [],
  pending: ["rendering", "dismissed"],
  rendered: [],
  rendering: ["rendered"],
} as const satisfies Record<
  DirectorProposalState,
  readonly DirectorProposalState[]
>

/** True when a proposal may move from `from` to `to`. */
export function canProposalTransition(
  from: DirectorProposalState,
  to: DirectorProposalState
): boolean {
  return (
    PROPOSAL_TRANSITIONS[from] as readonly DirectorProposalState[]
  ).includes(to)
}

/** Starts a newly received proposal in its initial state. */
export function createPendingProposal(
  proposal: Pick<Proposal, "id" | "summary" | "videos">
): Proposal {
  return { ...proposal, state: "pending" }
}

/** The user approved it; a take is rendering. Only a pending proposal can start. */
export function startProposalRender(
  proposal: Proposal,
  takeId: string,
  videos: readonly DirectorRevisionVideo[]
): Proposal {
  return canProposalTransition(proposal.state, "rendering")
    ? { ...proposal, state: "rendering", takeId, videos: [...videos] }
    : proposal
}

/** Every draft of the take has settled. */
export function finishProposalRender(proposal: Proposal): Proposal {
  return canProposalTransition(proposal.state, "rendered")
    ? { ...proposal, state: "rendered" }
    : proposal
}

/** The user (or a new director run) turned it down. Only a pending proposal can be dismissed. */
export function dismissProposal(proposal: Proposal): Proposal {
  return canProposalTransition(proposal.state, "dismissed")
    ? { ...proposal, state: "dismissed" }
    : proposal
}

/** A message with its pending proposal dismissed; any other message is returned as is. */
export function dismissPendingProposal(
  message: DirectorChatMessage
): DirectorChatMessage {
  return message.proposal?.state === "pending"
    ? { ...message, proposal: dismissProposal(message.proposal) }
    : message
}

/**
 * A proposal loaded from storage. A render cannot outlive its page, so one
 * that was rendering counts as rendered once its take exists, and as pending
 * (so it can be rendered again) when the take is gone.
 */
export function restoreProposal(
  proposal: Proposal,
  takeExists: boolean
): Proposal {
  if (proposal.state !== "rendering") return proposal
  return { ...proposal, state: takeExists ? "rendered" : "pending" }
}

/**
 * What a card shows for a proposal whose take can no longer be found
 * (cleared by a newer run), which the saved state alone does not say.
 */
export function isProposalTakeGone(
  proposal: Proposal,
  takeExists: boolean
): boolean {
  return (
    (proposal.state === "rendering" || proposal.state === "rendered") &&
    !takeExists
  )
}

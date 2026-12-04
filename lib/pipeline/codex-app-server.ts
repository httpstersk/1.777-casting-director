import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { StringDecoder } from "node:string_decoder"

import { resolveCodexBinaryPath } from "./constants"

/** Machine-readable failure categories emitted by {@link CodexProviderError}. */
export type CodexProviderErrorCode =
  | "auth_required"
  | "binary_missing"
  | "protocol_error"
  | "turn_failed"
  | "unsupported_cli"
  | "usage_limit"

/**
 * Safe, user-actionable error raised when the optional local `codex app-server`
 * provider cannot serve a request. `publicMessage` never contains raw stack
 * traces, environment tokens, or host filesystem paths.
 */
export class CodexProviderError extends Error {
  readonly code: CodexProviderErrorCode
  readonly httpStatus: number
  readonly publicMessage: string

  constructor(
    code: CodexProviderErrorCode,
    publicMessage: string,
    options?: { cause?: unknown; httpStatus?: number }
  ) {
    super(publicMessage, options?.cause ? { cause: options.cause } : undefined)
    this.name = "CodexProviderError"
    this.code = code
    this.publicMessage = publicMessage
    this.httpStatus = options?.httpStatus ?? defaultHttpStatusForCode(code)
  }
}

function defaultHttpStatusForCode(code: CodexProviderErrorCode): number {
  switch (code) {
    case "usage_limit":
      return 429
    case "auth_required":
    case "binary_missing":
    case "unsupported_cli":
      return 503
    case "protocol_error":
    case "turn_failed":
      return 502
  }
}

/** Type guard for {@link CodexProviderError}. */
export function isCodexProviderError(
  error: unknown
): error is CodexProviderError {
  return error instanceof CodexProviderError
}

/** Dynamic function tool definition registered on `thread/start`. */
export interface CodexDynamicToolSpec {
  description: string
  inputSchema: unknown
  name: string
  type: "function"
}

/** Structured user input item accepted by `turn/start`. */
export type CodexUserInput =
  | { text: string; text_elements: []; type: "text" }
  | { path: string; type: "localImage" }
  | { type: "image"; url: string }

/** Server-to-client `item/tool/call` parameters. */
export interface CodexDynamicToolCallParams {
  arguments: unknown
  callId: string
  namespace?: string | null
  threadId: string
  tool: string
  turnId: string
}

/** Response sent back for a server-initiated `item/tool/call` request. */
export interface CodexDynamicToolCallResponse {
  contentItems: Array<{ text: string; type: "inputText" }>
  success: boolean
}

/** Minimal subset of a completed `ThreadItem` inspected by studio runners. */
export interface CodexCompletedItem {
  id?: string
  text?: string
  type: string
}

/** Control callbacks handed to `onDynamicToolCall` during an active turn. */
export interface CodexDynamicToolCallControls {
  /** Requests graceful interruption of the current turn after this tool response is sent. */
  interruptTurn: () => void
}

/** Safe readiness status returned by {@link CodexAppServerClient.checkHealth}. */
export interface CodexHealthStatus {
  available: boolean
  defaultModel?: string
  planType?: string
  reason?: string
}

/** Options for {@link CodexAppServerClient.runTurn}. */
export interface CodexTurnOptions {
  abortSignal?: AbortSignal
  baseInstructions?: string
  developerInstructions?: string
  dynamicTools?: readonly CodexDynamicToolSpec[]
  effort?: string
  input: readonly CodexUserInput[]
  model?: string
  onDelta?: (delta: string) => void
  onDynamicToolCall?: (
    params: CodexDynamicToolCallParams,
    controls: CodexDynamicToolCallControls
  ) => Promise<CodexDynamicToolCallResponse>
  onItemCompleted?: (item: CodexCompletedItem) => void
}

/** Terminal output of a completed or gracefully interrupted Codex turn. */
export interface CodexTurnResult {
  finalText: string
  interrupted: boolean
  model: string
  threadId: string
  turnId: string
}

/** Options for constructing a {@link CodexAppServerClient} (overridden in unit tests). */
export interface CodexAppServerClientOptions {
  binaryPath?: string
  handshakeTimeoutMs?: number
  healthCacheTtlMs?: number
  idleTimeoutMs?: number
  spawnArgs?: readonly string[]
}

interface JsonRpcResponseEnvelope {
  error?: { code?: number; data?: unknown; message?: string }
  id?: number | string
  method?: string
  params?: unknown
  result?: unknown
}

interface PendingRpc {
  method: string
  reject: (error: Error) => void
  resolve: (value: unknown) => void
  timer?: ReturnType<typeof setTimeout>
}

interface ActiveTurnState {
  abortByCaller: boolean
  abortCleanup?: () => void
  completedAgentTexts: string[]
  deltaText: string
  interruptRequested: boolean
  model: string
  onDelta?: (delta: string) => void
  onDynamicToolCall?: CodexTurnOptions["onDynamicToolCall"]
  onItemCompleted?: CodexTurnOptions["onItemCompleted"]
  reject: (error: Error) => void
  resolve: (result: CodexTurnResult) => void
  settled: boolean
  threadId: string
  turnId: string | null
}

interface AccountReadResponse {
  account: {
    planType?: string
    type: string
  } | null
  requiresOpenaiAuth: boolean
}

interface ModelListResponse {
  data: Array<{
    id?: string
    isDefault?: boolean
    model?: string
  }>
}

interface ThreadStartResponse {
  model: string
  thread: { id: string }
}

interface TurnStartResponse {
  turn: { id: string }
}

interface TurnErrorPayload {
  additionalDetails?: string | null
  codexErrorInfo?: string | { [key: string]: unknown } | null
  message?: string
}

interface TurnCompletedNotification {
  threadId: string
  turn: {
    error?: TurnErrorPayload | null
    id: string
    status: "completed" | "failed" | "inProgress" | "interrupted"
  }
}

const DEFAULT_HANDSHAKE_TIMEOUT_MS = 8_000
const DEFAULT_HEALTH_CACHE_TTL_MS = 15_000
const DEFAULT_IDLE_TIMEOUT_MS = 10 * 60_000
const MAX_STDERR_LINES = 20

/**
 * Default CLI flags for isolating `codex app-server` when invoked by studio
 * agents: disables external MCP servers and built-in shell execution features
 * so the agent only sees our declared `dynamicTools`.
 */
export const DEFAULT_CODEX_APP_SERVER_ARGS = [
  "app-server",
  "-c",
  "mcp_servers={}",
  "-c",
  "features.shell_tool=false",
  "-c",
  "features.shell_snapshot=false",
  "-c",
  "features.unified_exec=false",
  "-c",
  "features.sleep_tool=false",
] as const

function createAbortError(reason?: unknown): Error {
  if (reason instanceof Error && reason.name === "AbortError") {
    return reason
  }
  const error = new Error("Aborted")
  error.name = "AbortError"
  return error
}

function formatPlanType(raw?: string): string | undefined {
  if (!raw) return undefined
  const normalized = raw.trim().toLowerCase()
  if (!normalized || normalized === "unknown") return undefined
  return normalized.charAt(0).toUpperCase() + normalized.slice(1)
}

function isUsageLimitErrorInfo(
  info: TurnErrorPayload["codexErrorInfo"]
): boolean {
  if (info === "usageLimitExceeded") return true
  if (info && typeof info === "object" && "usageLimitExceeded" in info) {
    return true
  }
  return false
}

function sanitizeTurnFailure(
  error?: TurnErrorPayload | null
): CodexProviderError {
  if (isUsageLimitErrorInfo(error?.codexErrorInfo)) {
    return new CodexProviderError(
      "usage_limit",
      "Codex subscription usage limit reached. Try again later or switch the provider toggle to OpenAI API.",
      { httpStatus: 429 }
    )
  }

  const rawMessage = error?.message?.trim()
  if (rawMessage && /sign\s*in|login|unauth|token/i.test(rawMessage)) {
    return new CodexProviderError(
      "auth_required",
      "Codex is not signed in. Run `codex login` in your terminal and try again.",
      { httpStatus: 503 }
    )
  }

  return new CodexProviderError(
    "turn_failed",
    rawMessage && rawMessage.length <= 240 && !/[\\/]/.test(rawMessage)
      ? `Codex request failed: ${rawMessage}`
      : "Codex could not complete this request. Check the server logs or switch to OpenAI API.",
    { httpStatus: 502 }
  )
}

/**
 * Long-lived JSON-RPC (JSONL over stdio) client for a local `codex app-server`
 * subprocess. Multiplexes concurrent ephemeral threads safely across Next.js
 * route handlers, enforces read-only isolation, and automatically declines any
 * unexpected host execution or file-change approval prompts.
 */
export class CodexAppServerClient {
  private readonly activeTurns = new Map<string, ActiveTurnState>()
  private authVerifiedAt = 0
  private readonly binaryPath: string
  private child: ChildProcessWithoutNullStreams | null = null
  private readonly handshakeTimeoutMs: number
  private healthCache: { expiresAt: number; status: CodexHealthStatus } | null =
    null
  private readonly healthCacheTtlMs: number
  private healthProbePromise: Promise<CodexHealthStatus> | null = null
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private readonly idleTimeoutMs: number
  private nextRequestId = 1
  private readonly pendingRpcs = new Map<number, PendingRpc>()
  private scratchDir: string | null = null
  private readonly spawnArgs: readonly string[]
  private startPromise: Promise<void> | null = null
  private readonly stderrLines: string[] = []
  private stdoutBuffer = ""
  private readonly stdoutDecoder = new StringDecoder("utf8")

  constructor(options: CodexAppServerClientOptions = {}) {
    this.binaryPath = options.binaryPath ?? resolveCodexBinaryPath()
    this.spawnArgs = options.spawnArgs ?? DEFAULT_CODEX_APP_SERVER_ARGS
    this.handshakeTimeoutMs =
      options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS
    this.healthCacheTtlMs =
      options.healthCacheTtlMs ?? DEFAULT_HEALTH_CACHE_TTL_MS
    this.idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS
  }

  /** Configured binary path or executable name used by this client. */
  get configuredBinaryPath(): string {
    return this.binaryPath
  }

  /**
   * Probes whether the local `codex app-server` binary is installed, supports
   * the JSON-RPC protocol, and has an active authenticated account.
   * Never throws; returns a safe status object suitable for API responses.
   */
  async checkHealth(options?: {
    forceRefresh?: boolean
  }): Promise<CodexHealthStatus> {
    const now = Date.now()
    if (
      !options?.forceRefresh &&
      this.healthCache &&
      this.healthCache.expiresAt > now
    ) {
      return this.healthCache.status
    }

    if (this.healthProbePromise) {
      return this.healthProbePromise
    }

    const probe = this.probeHealthInternal().finally(() => {
      this.healthProbePromise = null
    })
    this.healthProbePromise = probe
    return probe
  }

  private async probeHealthInternal(): Promise<CodexHealthStatus> {
    try {
      await this.ensureStarted()
      const accountResponse = await this.sendRequest<AccountReadResponse>(
        "account/read",
        {},
        this.handshakeTimeoutMs
      )

      if (!accountResponse.account && accountResponse.requiresOpenaiAuth) {
        const status: CodexHealthStatus = {
          available: false,
          reason: "Codex is not signed in. Run `codex login` in your terminal.",
        }
        this.setHealthCache(status)
        return status
      }

      this.authVerifiedAt = Date.now()
      const planType = formatPlanType(accountResponse.account?.planType)
      let defaultModel: string | undefined

      try {
        const models = await this.sendRequest<ModelListResponse>(
          "model/list",
          { limit: 20 },
          this.handshakeTimeoutMs
        )
        const preferred =
          models.data?.find((entry) => entry.isDefault) ?? models.data?.[0]
        defaultModel = preferred?.model || preferred?.id
      } catch {
        // `model/list` is informational only; an authenticated server is still usable.
      }

      const status: CodexHealthStatus = {
        available: true,
        ...(defaultModel ? { defaultModel } : {}),
        ...(planType ? { planType } : {}),
      }
      this.setHealthCache(status)
      return status
    } catch (error) {
      const reason = isCodexProviderError(error)
        ? error.publicMessage
        : "Local Codex app-server is unavailable."
      const status: CodexHealthStatus = { available: false, reason }
      this.setHealthCache(status)
      return status
    } finally {
      this.scheduleIdleShutdownIfPossible()
    }
  }

  private setHealthCache(status: CodexHealthStatus): void {
    this.healthCache = {
      expiresAt: Date.now() + this.healthCacheTtlMs,
      status,
    }
  }

  /**
   * Starts an ephemeral read-only Codex thread, submits one turn, streams
   * deltas and dynamic tool calls, and settles when the turn completes.
   */
  async runTurn(options: CodexTurnOptions): Promise<CodexTurnResult> {
    if (options.abortSignal?.aborted) {
      throw createAbortError(options.abortSignal.reason)
    }

    this.clearIdleTimer()
    await this.ensureAuthenticated()

    const scratchDir = this.ensureScratchDir()
    const started = await this.sendRequest<ThreadStartResponse>(
      "thread/start",
      {
        approvalPolicy: "never",
        baseInstructions: options.baseInstructions ?? null,
        cwd: scratchDir,
        developerInstructions: options.developerInstructions ?? null,
        dynamicTools:
          options.dynamicTools && options.dynamicTools.length > 0
            ? [...options.dynamicTools]
            : null,
        ephemeral: true,
        model: options.model ?? null,
        sandbox: "read-only",
      }
    )

    const threadId = started.thread.id
    const resolvedModel = started.model

    if (options.abortSignal?.aborted) {
      throw createAbortError(options.abortSignal.reason)
    }

    return new Promise<CodexTurnResult>((resolve, reject) => {
      const state: ActiveTurnState = {
        abortByCaller: false,
        completedAgentTexts: [],
        deltaText: "",
        interruptRequested: false,
        model: resolvedModel,
        onDelta: options.onDelta,
        onDynamicToolCall: options.onDynamicToolCall,
        onItemCompleted: options.onItemCompleted,
        reject,
        resolve,
        settled: false,
        threadId,
        turnId: null,
      }

      const cleanupTurn = () => {
        state.abortCleanup?.()
        state.abortCleanup = undefined
        this.activeTurns.delete(threadId)
        this.scheduleIdleShutdownIfPossible()
      }

      const settleResolve = (result: CodexTurnResult) => {
        if (state.settled) return
        state.settled = true
        cleanupTurn()
        resolve(result)
      }

      const settleReject = (error: Error) => {
        if (state.settled) return
        state.settled = true
        cleanupTurn()
        reject(error)
      }

      state.resolve = settleResolve
      state.reject = settleReject
      this.activeTurns.set(threadId, state)

      if (options.abortSignal) {
        const onAbort = () => {
          state.abortByCaller = true
          this.sendTurnInterrupt(state)
          settleReject(createAbortError(options.abortSignal?.reason))
        }
        if (options.abortSignal.aborted) {
          onAbort()
          return
        }
        options.abortSignal.addEventListener("abort", onAbort, { once: true })
        state.abortCleanup = () => {
          options.abortSignal?.removeEventListener("abort", onAbort)
        }
      }

      void this.sendRequest<TurnStartResponse>("turn/start", {
        effort: options.effort ?? null,
        input: [...options.input],
        threadId,
      })
        .then((turnStart) => {
          state.turnId = turnStart.turn.id
          if (state.abortByCaller || state.interruptRequested) {
            this.sendTurnInterrupt(state)
          }
        })
        .catch((error) => {
          const wrapped = isCodexProviderError(error)
            ? error
            : new CodexProviderError(
                "turn_failed",
                error instanceof Error && error.message
                  ? `Codex turn failed to start: ${error.message}`
                  : "Codex turn failed to start.",
                { cause: error }
              )
          settleReject(wrapped)
        })
    })
  }

  /** Gracefully terminates the underlying `codex app-server` subprocess and removes scratch state. */
  shutdown(): void {
    this.clearIdleTimer()
    const child = this.child
    this.child = null
    this.startPromise = null
    this.authVerifiedAt = 0
    this.healthCache = null

    const shutdownError = new CodexProviderError(
      "protocol_error",
      "Codex app-server stopped before finishing the request."
    )
    this.rejectAllPending(shutdownError)

    if (child && !child.killed) {
      try {
        child.kill("SIGTERM")
      } catch {
        // Ignore already-exited subprocesses.
      }
    }

    this.removeScratchDir()
  }

  private async ensureAuthenticated(): Promise<void> {
    await this.ensureStarted()

    if (Date.now() - this.authVerifiedAt < this.healthCacheTtlMs) {
      return
    }

    const accountResponse = await this.sendRequest<AccountReadResponse>(
      "account/read",
      {},
      this.handshakeTimeoutMs
    )
    if (!accountResponse.account && accountResponse.requiresOpenaiAuth) {
      this.healthCache = null
      throw new CodexProviderError(
        "auth_required",
        "Codex is not signed in. Run `codex login` in your terminal and try again."
      )
    }
    this.authVerifiedAt = Date.now()
  }

  private async ensureStarted(): Promise<void> {
    if (this.child && !this.child.killed && this.child.exitCode === null) {
      if (this.startPromise) {
        return this.startPromise
      }
      return
    }

    if (this.startPromise) {
      return this.startPromise
    }

    const start = this.spawnAndInitialize().catch((error) => {
      this.startPromise = null
      throw error
    })
    this.startPromise = start
    return start
  }

  private async spawnAndInitialize(): Promise<void> {
    const scratchDir = this.ensureScratchDir()
    this.stderrLines.length = 0
    this.stdoutBuffer = ""

    let child: ChildProcessWithoutNullStreams
    try {
      child = spawn(this.binaryPath, [...this.spawnArgs], {
        cwd: scratchDir,
        shell: false,
        stdio: ["pipe", "pipe", "pipe"],
      })
    } catch (error) {
      throw this.mapSpawnError(error)
    }

    this.child = child

    let spawnError: Error | null = null
    const spawnReady = new Promise<void>((resolve, reject) => {
      const onSpawn = () => {
        child.off("error", onError)
        resolve()
      }
      const onError = (error: NodeJS.ErrnoException) => {
        child.off("spawn", onSpawn)
        spawnError = this.mapSpawnError(error)
        reject(spawnError)
      }
      child.once("spawn", onSpawn)
      child.once("error", onError)
    })

    child.stdout.on("data", (chunk: Buffer) => {
      this.handleStdoutChunk(chunk)
    })

    child.stderr.on("data", (chunk: Buffer) => {
      const lines = chunk.toString("utf8").split(/\r?\n/).filter(Boolean)
      for (const line of lines) {
        this.stderrLines.push(line)
        if (this.stderrLines.length > MAX_STDERR_LINES) {
          this.stderrLines.shift()
        }
      }
    })

    child.on("error", (error: NodeJS.ErrnoException) => {
      if (this.child !== child) return
      const mapped = this.mapSpawnError(error)
      this.handleChildTermination(child, mapped)
    })

    child.on("exit", (code, signal) => {
      if (this.child !== child) return
      const stderrSummary = this.stderrLines.join(" | ")
      if (stderrSummary) {
        console.error(
          `[codex-app-server] exited (code=${code}, signal=${signal}): ${stderrSummary}`
        )
      }
      const error =
        spawnError ??
        new CodexProviderError(
          this.authVerifiedAt === 0 && code !== 0
            ? "unsupported_cli"
            : "protocol_error",
          this.authVerifiedAt === 0 && code !== 0
            ? "Installed `codex` CLI does not support `codex app-server`. Upgrade `@openai/codex` or set `CODEX_BIN`."
            : "Local Codex app-server exited unexpectedly. Try running the step again."
        )
      this.handleChildTermination(child, error)
    })

    await spawnReady

    try {
      await this.sendRequest(
        "initialize",
        {
          capabilities: {
            experimentalApi: true,
            requestAttestation: false,
          },
          clientInfo: {
            name: "1.777-casting-director",
            title: "1.777 Casting Director",
            version: "1.22.3",
          },
        },
        this.handshakeTimeoutMs
      )
      this.writeMessage({ method: "initialized" })
    } catch (error) {
      this.shutdown()
      if (isCodexProviderError(error)) {
        throw error
      }
      throw new CodexProviderError(
        "unsupported_cli",
        "Installed `codex` CLI failed the `app-server` handshake. Upgrade `@openai/codex` or set `CODEX_BIN`.",
        { cause: error }
      )
    }
  }

  private mapSpawnError(error: unknown): CodexProviderError {
    const code = (error as NodeJS.ErrnoException | undefined)?.code
    if (code === "ENOENT") {
      return new CodexProviderError(
        "binary_missing",
        "Codex CLI not found. Install `@openai/codex` (Rust CLI) or set `CODEX_BIN`.",
        { cause: error }
      )
    }
    return new CodexProviderError(
      "unsupported_cli",
      "Could not start local `codex app-server`. Check your Codex installation or `CODEX_BIN`.",
      { cause: error }
    )
  }

  private handleChildTermination(
    exitedChild: ChildProcessWithoutNullStreams,
    error: Error
  ): void {
    if (this.child !== exitedChild) return
    this.child = null
    this.startPromise = null
    this.authVerifiedAt = 0
    this.healthCache = null
    this.clearIdleTimer()
    this.rejectAllPending(error)
  }

  private rejectAllPending(error: Error): void {
    for (const pending of this.pendingRpcs.values()) {
      if (pending.timer) clearTimeout(pending.timer)
      pending.reject(error)
    }
    this.pendingRpcs.clear()

    for (const turn of this.activeTurns.values()) {
      turn.reject(error)
    }
    this.activeTurns.clear()
  }

  private handleStdoutChunk(chunk: Buffer): void {
    this.stdoutBuffer += this.stdoutDecoder.write(chunk)
    let newlineIndex = this.stdoutBuffer.indexOf("\n")
    while (newlineIndex !== -1) {
      const line = this.stdoutBuffer.slice(0, newlineIndex).trim()
      this.stdoutBuffer = this.stdoutBuffer.slice(newlineIndex + 1)
      if (line) {
        this.handleIncomingLine(line)
      }
      newlineIndex = this.stdoutBuffer.indexOf("\n")
    }
  }

  private handleIncomingLine(line: string): void {
    let message: JsonRpcResponseEnvelope
    try {
      message = JSON.parse(line) as JsonRpcResponseEnvelope
    } catch {
      console.error("[codex-app-server] ignoring non-JSON stdout line:", line)
      return
    }

    // Response to a client-initiated JSON-RPC request.
    if (message.id !== undefined && message.method === undefined) {
      const numericId =
        typeof message.id === "number" ? message.id : Number(message.id)
      const pending = this.pendingRpcs.get(numericId)
      if (!pending) return
      this.pendingRpcs.delete(numericId)
      if (pending.timer) clearTimeout(pending.timer)

      if (message.error) {
        const rpcMessage =
          message.error.message || `RPC ${pending.method} failed`
        pending.reject(
          new CodexProviderError("protocol_error", rpcMessage, {
            cause: message.error,
          })
        )
      } else {
        pending.resolve(message.result)
      }
      return
    }

    // Server-initiated request requiring a JSON-RPC response.
    if (message.id !== undefined && typeof message.method === "string") {
      void this.handleServerRequest(message.id, message.method, message.params)
      return
    }

    // Server notification.
    if (typeof message.method === "string") {
      this.handleNotification(message.method, message.params)
    }
  }

  private async handleServerRequest(
    id: number | string,
    method: string,
    params: unknown
  ): Promise<void> {
    if (method === "item/tool/call") {
      const callParams = params as CodexDynamicToolCallParams
      const turn = this.activeTurns.get(callParams.threadId)
      if (!turn?.onDynamicToolCall) {
        this.writeMessage({
          id,
          result: {
            contentItems: [
              {
                text: `Tool "${callParams.tool}" is not registered on this thread.`,
                type: "inputText",
              },
            ],
            success: false,
          } satisfies CodexDynamicToolCallResponse,
        })
        return
      }

      let shouldInterruptAfterReply = false
      const controls: CodexDynamicToolCallControls = {
        interruptTurn: () => {
          shouldInterruptAfterReply = true
          turn.interruptRequested = true
        },
      }

      try {
        const response = await turn.onDynamicToolCall(callParams, controls)
        this.writeMessage({ id, result: response })
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Tool execution failed."
        this.writeMessage({
          id,
          result: {
            contentItems: [{ text: message, type: "inputText" }],
            success: false,
          } satisfies CodexDynamicToolCallResponse,
        })
      }

      if (shouldInterruptAfterReply) {
        this.sendTurnInterrupt(turn)
      }
      return
    }

    // Strictly decline any host execution, file edit, or elicitation prompt.
    if (
      method === "item/commandExecution/requestApproval" ||
      method === "item/fileChange/requestApproval"
    ) {
      this.writeMessage({ id, result: { decision: "decline" } })
      return
    }

    if (method === "mcpServer/elicitation/request") {
      this.writeMessage({
        id,
        result: { _meta: null, action: "decline", content: null },
      })
      return
    }

    if (method === "item/tool/requestUserInput") {
      this.writeMessage({ id, result: { answers: {} } })
      return
    }

    this.writeMessage({
      error: {
        code: -32601,
        message: `Unsupported or declined server request: ${method}`,
      },
      id,
    })
  }

  private handleNotification(method: string, params: unknown): void {
    if (method === "item/agentMessage/delta") {
      const payload = params as { delta?: string; threadId?: string }
      if (!payload.threadId || !payload.delta) return
      const turn = this.activeTurns.get(payload.threadId)
      if (!turn || turn.settled) return
      turn.deltaText += payload.delta
      turn.onDelta?.(payload.delta)
      return
    }

    if (method === "item/completed") {
      const payload = params as {
        item?: CodexCompletedItem
        threadId?: string
      }
      if (!payload.threadId || !payload.item) return
      const turn = this.activeTurns.get(payload.threadId)
      if (!turn || turn.settled) return
      if (
        payload.item.type === "agentMessage" &&
        typeof payload.item.text === "string"
      ) {
        turn.completedAgentTexts.push(payload.item.text)
      }
      turn.onItemCompleted?.(payload.item)
      return
    }

    if (method === "turn/completed") {
      const payload = params as TurnCompletedNotification
      const turn = this.activeTurns.get(payload.threadId)
      if (!turn || turn.settled) return

      const finalText =
        turn.completedAgentTexts.length > 0
          ? turn.completedAgentTexts.join("\n\n")
          : turn.deltaText

      if (payload.turn.status === "completed") {
        turn.resolve({
          finalText,
          interrupted: false,
          model: turn.model,
          threadId: turn.threadId,
          turnId: payload.turn.id,
        })
        return
      }

      if (payload.turn.status === "interrupted") {
        if (turn.abortByCaller) {
          turn.reject(createAbortError())
        } else if (turn.interruptRequested) {
          turn.resolve({
            finalText,
            interrupted: true,
            model: turn.model,
            threadId: turn.threadId,
            turnId: payload.turn.id,
          })
        } else {
          turn.reject(
            new CodexProviderError(
              "turn_failed",
              "Codex interrupted the request before completing."
            )
          )
        }
        return
      }

      turn.reject(sanitizeTurnFailure(payload.turn.error))
    }
  }

  private sendTurnInterrupt(turn: ActiveTurnState): void {
    if (!turn.turnId || !this.child || this.child.killed) return
    void this.sendRequest("turn/interrupt", {
      threadId: turn.threadId,
      turnId: turn.turnId,
    }).catch(() => undefined)
  }

  private sendRequest<TResult = unknown>(
    method: string,
    params: unknown,
    timeoutMs?: number
  ): Promise<TResult> {
    if (!this.child || this.child.killed || this.child.exitCode !== null) {
      return Promise.reject(
        new CodexProviderError(
          "protocol_error",
          "Codex app-server is not running."
        )
      )
    }

    const id = this.nextRequestId++
    return new Promise<TResult>((resolve, reject) => {
      const entry: PendingRpc = {
        method,
        reject,
        resolve: (value) => resolve(value as TResult),
      }
      if (timeoutMs !== undefined) {
        entry.timer = setTimeout(() => {
          this.pendingRpcs.delete(id)
          reject(
            new CodexProviderError(
              "protocol_error",
              `Codex app-server timed out waiting for ${method}.`
            )
          )
        }, timeoutMs)
      }
      this.pendingRpcs.set(id, entry)
      this.writeMessage({ id, method, params })
    })
  }

  private writeMessage(payload: Record<string, unknown>): void {
    if (!this.child || this.child.killed || this.child.stdin.destroyed) return
    this.child.stdin.write(`${JSON.stringify(payload)}\n`)
  }

  private ensureScratchDir(): string {
    if (this.scratchDir && fs.existsSync(this.scratchDir)) {
      return this.scratchDir
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cd-codex-empty-"))
    fs.chmodSync(dir, 0o700)
    this.scratchDir = dir
    return dir
  }

  private removeScratchDir(): void {
    if (!this.scratchDir) return
    const dir = this.scratchDir
    this.scratchDir = null
    try {
      fs.rmSync(dir, { force: true, recursive: true })
    } catch {
      // Best-effort cleanup of temp scratch directory.
    }
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
  }

  private scheduleIdleShutdownIfPossible(): void {
    this.clearIdleTimer()
    if (
      !this.child ||
      this.activeTurns.size > 0 ||
      this.pendingRpcs.size > 0 ||
      this.idleTimeoutMs <= 0
    ) {
      return
    }
    this.idleTimer = setTimeout(() => {
      if (this.activeTurns.size === 0 && this.pendingRpcs.size === 0) {
        this.shutdown()
      }
    }, this.idleTimeoutMs)
    this.idleTimer.unref?.()
  }
}

const SINGLETON_KEY = Symbol.for("casting-director.codex-app-server.client")
const CLEANUP_KEY = Symbol.for("casting-director.codex-app-server.cleanup")

type GlobalCodexStore = typeof globalThis & {
  [SINGLETON_KEY]?: CodexAppServerClient
  [CLEANUP_KEY]?: boolean
}

function registerProcessCleanup(): void {
  const store = globalThis as GlobalCodexStore
  if (store[CLEANUP_KEY]) return
  store[CLEANUP_KEY] = true

  const shutdownSingleton = () => {
    store[SINGLETON_KEY]?.shutdown()
  }

  process.once("exit", shutdownSingleton)
  process.once("beforeExit", shutdownSingleton)
}

/**
 * Returns the process-wide HMR-safe {@link CodexAppServerClient} singleton for
 * the current `CODEX_BIN` setting. Never spawns a subprocess until a health
 * check or turn is actually requested.
 */
export function getCodexAppServerClient(): CodexAppServerClient {
  const store = globalThis as GlobalCodexStore
  const desiredBinary = resolveCodexBinaryPath()
  const existing = store[SINGLETON_KEY]

  if (existing && existing.configuredBinaryPath === desiredBinary) {
    return existing
  }

  existing?.shutdown()
  const created = new CodexAppServerClient({ binaryPath: desiredBinary })
  store[SINGLETON_KEY] = created
  registerProcessCleanup()
  return created
}
